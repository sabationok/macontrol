import Darwin
import Foundation

/// All lifecycle state is owned by the worker's main queue.
final class PluginSupervisor {
    private final class Child {
        let process = Process()
        let input = Pipe()
        let output = Pipe()
        let writes = DispatchQueue(label: "macontrol.plugin.stdin")
        var ready = false
        var stopping = false
        var failure: String?

        func send(_ type: String, _ data: [String: Any]) {
            let handle = input.fileHandleForWriting
            writes.async { JSONLine.send(type, data, to: handle.fileDescriptor) }
        }

        func closeInput() {
            let handle = input.fileHandleForWriting
            writes.async { try? handle.close() }
        }
    }

    private final class Slot {
        let id: String
        let reports: Set<String>
        /// Guard keys this plugin owns (`awake.` / `sleep.`); nil: the plugin sends no guard requests.
        let keyPrefix: String?
        var enabled = false
        var config: [String: Any]?
        var version: String?
        var child: Child?
        var retry: DispatchWorkItem?
        var failures = 0

        init(_ id: String, reports: Set<String>, keyPrefix: String? = nil) {
            self.id = id
            self.reports = reports
            self.keyPrefix = keyPrefix
        }
    }

    private static let sessionReports: Set<String> = ["guard.apply", "guard.release", "notice"]
    private let slots = [
        "memory": Slot("memory", reports: ["memory", "memory.fast"]),
        "awake": Slot("awake", reports: PluginSupervisor.sessionReports, keyPrefix: "awake."),
        "sleeper": Slot("sleeper", reports: PluginSupervisor.sessionReports, keyPrefix: "sleep."),
    ]
    /// Request id → the plugin that sent it: the answer goes back to that plugin only (and not to the server).
    private var requests: [String: String] = [:]
    /// The guard's last known leases: a plugin that starts later (a respawn) gets them to sweep its own orphans.
    private var guardLeases: [[String: Any]]?
    var onGuardCommand: (String, [String: Any]) -> Void = { _, _ in }
    private let directory: URL
    private let forward: (String, [String: Any]) -> Void
    private var shuttingDown = false

    init(forward: @escaping (String, [String: Any]) -> Void) {
        directory = Bundle.main.executableURL!.deletingLastPathComponent().appendingPathComponent("plugins", isDirectory: true)
        self.forward = forward
    }

    func configure(_ data: [String: Any]) {
        guard !shuttingDown, let id = data["id"] as? String else { return }
        guard let slot = slots[id], let enabled = data["enabled"] as? Bool,
              let config = data["config"] as? [String: Any] else {
            forward("plugin.error", ["id": id, "error": "unknown plugin or invalid config envelope"])
            return
        }
        let wasEnabled = slot.enabled
        slot.enabled = enabled
        slot.config = config
        if !enabled {
            slot.retry?.cancel()
            slot.retry = nil
            slot.failures = 0
            if let child = slot.child { stop(child) }
            else if wasEnabled { status(slot, "stopped") }
        } else if let child = slot.child {
            if child.ready && !child.stopping { child.send("plugin.config", data) }
        } else if slot.retry == nil {
            launch(slot)
        }
    }

    /// A `result` for a request a plugin sent goes to that plugin alone. Returns false for the server's own requests.
    func routeResult(_ data: [String: Any]) -> Bool {
        guard let id = data["id"] as? String, let slotId = requests.removeValue(forKey: id) else { return false }
        if let child = slots[slotId]?.child, child.ready, !child.stopping { child.send("result", data) }
        return true
    }

    func guardMessage(_ type: String, _ data: [String: Any]) {
        if type == "guard.state" || type == "guard.leases", let leases = data["leases"] as? [[String: Any]] { guardLeases = leases }
        for id in ["awake", "sleeper"] {
            guard let child = slots[id]?.child, child.ready, !child.stopping else { continue }
            child.send(type, data)
        }
    }

    func shutdown(immediately: Bool = false) {
        shuttingDown = true
        for slot in slots.values {
            slot.retry?.cancel()
            guard let child = slot.child else { continue }
            stop(child)
            if immediately {
                // A child that stopped reading can leave a pipe write blocked until it exits.
                if child.process.isRunning { kill(child.process.processIdentifier, SIGKILL) }
                child.writes.sync {}
            }
        }
    }

    private func launch(_ slot: Slot) {
        guard !shuttingDown, slot.enabled, slot.child == nil else { return }
        let child = Child()
        let process = child.process
        process.executableURL = directory.appendingPathComponent("mc-\(slot.id)")
        process.standardInput = child.input
        process.standardOutput = child.output
        process.standardError = FileHandle.standardError
        process.terminationHandler = { [weak self, weak slot, weak child] process in
            DispatchQueue.main.async {
                guard let self, let slot, let child, slot.child === child else { return }
                slot.child = nil
                if self.shuttingDown { return }
                if (child.stopping && child.failure == nil) || !slot.enabled {
                    self.status(slot, "stopped")
                    self.launch(slot)
                } else {
                    self.crashed(slot, child.failure ?? "exit status \(process.terminationStatus)")
                }
            }
        }
        do {
            try process.run()
        } catch {
            crashed(slot, error.localizedDescription)
            return
        }
        slot.child = child
        let output = child.output.fileHandleForReading
        Thread.detachNewThread { [weak self, weak slot, weak child] in
            JSONLine.read(from: output) { line in
                DispatchQueue.main.async {
                    guard let self, let slot, let child, slot.child === child, !child.stopping else { return }
                    self.receive(line, from: child, slot: slot)
                }
            }
        }
        child.send("hello", [:])
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self, weak slot, weak child] in
            guard let self, let slot, let child, slot.child === child, !child.ready, !child.stopping else { return }
            child.failure = "plugin hello timed out"
            self.stop(child)
        }
    }

    private func receive(_ line: JSONLine, from child: Child, slot: Slot) {
        if !child.ready {
            guard line.type == "hello", let bytes = try? JSONSerialization.data(withJSONObject: line.data),
                  let hello = try? JSONDecoder().decode(PluginHello.self, from: bytes), hello.id == slot.id,
                  hello.protocol == PluginHello.protocolVersion, hello.lifetime == .worker, !hello.version.isEmpty else {
                child.failure = "invalid plugin hello"
                stop(child)
                return
            }
            child.ready = true
            slot.version = hello.version
            status(slot, "running")
            if let leases = guardLeases, slot.keyPrefix != nil { child.send("guard.leases", ["leases": leases]) }
            if let config = slot.config {
                child.send("plugin.config", ["id": slot.id, "enabled": true, "config": config])
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 60) { [weak slot, weak child] in
                guard let slot, let child, slot.child === child, !child.stopping else { return }
                slot.failures = 0
            }
        } else if slot.reports.contains(line.type) {
            if line.type.hasPrefix("guard.") { relayGuardRequest(line, from: child, slot: slot) }
            else { forward(line.type, line.data) }
        } else if line.type == "plugin.error", let error = line.data["error"] as? String {
            forward("plugin.error", ["id": slot.id, "error": error])
        }
    }

    /// One owner per lease key: a plugin may apply and release only keys under its own prefix.
    private func relayGuardRequest(_ line: JSONLine, from child: Child, slot: Slot) {
        let id = line.data["id"] as? String
        guard let prefix = slot.keyPrefix, let key = line.data["key"] as? String, key.hasPrefix(prefix) else {
            let error = "guard key is not owned by plugin \(slot.id)"
            if let id { child.send("result", ["id": id, "ok": false, "error": error]) }
            forward("plugin.error", ["id": slot.id, "error": error])
            return
        }
        if let id {
            if requests.count > 512 { requests.removeAll() }
            requests[id] = slot.id
        }
        onGuardCommand(line.type, line.data)
    }

    private func stop(_ child: Child) {
        guard !child.stopping else { return }
        child.stopping = true
        child.closeInput()
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak child] in
            guard let child, child.process.isRunning else { return }
            kill(child.process.processIdentifier, SIGKILL)
        }
    }

    private func crashed(_ slot: Slot, _ error: String) {
        status(slot, "crashed", error: error)
        let delay = min(30, 1 << min(slot.failures, 5))
        slot.failures += 1
        let retry = DispatchWorkItem { [weak self, weak slot] in
            guard let self, let slot else { return }
            slot.retry = nil
            self.launch(slot)
        }
        slot.retry = retry
        DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(delay), execute: retry)
    }

    private func status(_ slot: Slot, _ state: String, error: String? = nil) {
        var data: [String: Any] = ["id": slot.id, "state": state, "version": slot.version as Any? ?? NSNull()]
        data["error"] = error
        forward("plugin.status", data)
    }
}
