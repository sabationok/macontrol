import Foundation

/// Only these commands can be resolved from a manifest. No executable paths come over the wire.
enum GuardPrimitive: String {
    case disableSleep = "pmset.disablesleep"
    case shortcut = "shortcut.run"
    case displayOff = "display.off"
    case lock = "screen.lock"
    case scheduleSleep = "sleep.schedule"
    case cancelSleep = "sleep.cancel"
    case volume = "volume.set"
    /// Pause for whatever plays now (Now Playing). One-shot: nothing to put back.
    case mediaPause = "media.pause"
    /// Down of a fade: the guard puts back the volume it saw before `up` (kept in the lease).
    case volumeRestore = "volume.restore"

    func accepts(_ args: [String]) -> Bool {
        switch self {
        case .disableSleep:
            return args == ["0"] || args == ["1"]
        case .shortcut:
            guard args.count == 1, let name = args.first else { return false }
            return name.range(of: #"\Amc-[a-zA-Z0-9][a-zA-Z0-9-]{0,62}\z"#, options: .regularExpression) != nil
        case .volume:
            guard args.count == 1, let raw = args.first, let value = Int(raw) else { return false }
            return (0...100).contains(value) && String(value) == raw
        case .displayOff, .lock, .scheduleSleep, .cancelSleep, .volumeRestore, .mediaPause:
            return args.isEmpty
        }
    }

    static func validates(_ command: GuardCommand) -> Bool {
        Self(rawValue: command.run)?.accepts(command.args ?? []) == true
    }
}

/// Runs on the guard's serial queue. Shortcut time is bounded so lease cleanup can always proceed.
final class GuardPrimitives {
    private let queue: DispatchQueue
    private var sleepActions: [GuardLeaseRef: DispatchWorkItem] = [:]
    /// Called after a primitive changed (value) or put back (nil) a readable system value: the engine keeps the durable record.
    var onApplied: (String, String?) -> Void = { _, _ in }

    init(queue: DispatchQueue) { self.queue = queue }

    /// `soft` is true when every failure came from a shortcut or a volume change: a deleted shortcut or an output without
    /// volume control must not keep the lease forever. Only `pmset` and the like keep retrying.
    struct Result {
        var error: String?
        var soft = false
    }

    func run(_ changes: [GuardCommand], for ref: GuardLeaseRef, restoring: Bool, previousVolume: Int? = nil) -> Result {
        var result = Result()
        var onlyShortcuts = true
        for command in changes {
            if let error = run(command, for: ref, restoring: restoring, previousVolume: previousVolume) {
                if ![GuardPrimitive.shortcut, .volume, .volumeRestore, .mediaPause].map(\.rawValue).contains(command.run) { onlyShortcuts = false }
                if !restoring { return Result(error: error, soft: onlyShortcuts) }
                if result.error == nil { result.error = error }
            }
        }
        result.soft = result.error != nil && onlyShortcuts
        return result
    }

    private func run(_ command: GuardCommand, for ref: GuardLeaseRef, restoring: Bool, previousVolume: Int?) -> String? {
        let args = command.args ?? []
        guard let primitive = GuardPrimitive(rawValue: command.run), primitive.accepts(args) else {
            return "invalid guard primitive or arguments: \(command.run)"
        }
        switch primitive {
        case .disableSleep:
            let disabled = args == ["1"]
            // Unknown state (nil) still runs the down: never leave sleep blocked on a failed read.
            if !disabled && PowerService.isSleepBlocked() == false {
                onApplied(GuardPrimitive.disableSleep.rawValue, nil)
                return nil
            }
            let error = PowerService.setSleepDisabled(disabled)
            if error == nil { onApplied(GuardPrimitive.disableSleep.rawValue, disabled ? "1" : nil) }
            return error
        case .shortcut:
            return ShortcutService.run(args[0], timeout: 4)
        case .displayOff:
            DisplayService.sleepNow()
            return nil
        case .lock:
            return LockService.lockAndSleepDisplay() ? nil : "screen did not lock"
        case .mediaPause:
            return MediaService.pause()
        case .scheduleSleep:
            guard sleepActions[ref] == nil else { return nil }
            let action = DispatchWorkItem { [weak self] in
                self?.sleepActions.removeValue(forKey: ref)
                PowerService.sleepNow()
            }
            sleepActions[ref] = action
            queue.asyncAfter(deadline: .now() + 1.5, execute: action)
            return nil
        case .cancelSleep:
            sleepActions.removeValue(forKey: ref)?.cancel()
            return nil
        case .volume:
            let value = Int(args[0])!
            guard SoundService.setVolume(value) else { return "audio output does not support volume" }
            // A volume.set used as a down command puts a value back: it is not a new change to remember.
            if !restoring { onApplied("volume", "\(value):\(previousVolume ?? -1)") }
            return nil
        case .volumeRestore:
            guard let previousVolume else { return nil }
            guard SoundService.setVolume(previousVolume) else { return "audio output does not support volume" }
            onApplied("volume", nil)
            return nil
        }
    }

    var canHandOver: Bool { sleepActions.isEmpty }
}
