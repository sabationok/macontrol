import Foundation

/// Step 2 stored effects in the session cache. Adopt the existing down
/// commands until a plugin claims the matching declaration. Every effect that cannot be adopted is logged.
enum LegacyGuardMigration {
    static func read(_ store: GuardStore) -> (leases: [GuardLease], events: [GuardEvent]) {
        let events = store.loadEvents()
        let legacy = store.loadLegacyGuard()
        guard let snapshot = legacy?.snapshot else { return ([], events) }
        var leases: [GuardLease] = []

        func effect(_ title: String, _ up: GuardCommand, _ down: GuardCommand, until: Date?,
                    awakeRev: Int? = nil, sleeperRev: Int? = nil) {
            guard GuardPrimitive.validates(up), GuardPrimitive.validates(down) else {
                WorkerLog.write("mc-guard: legacy effect skipped (invalid command): \(title)")
                return
            }
            let ref = GuardLeaseRef(key: "handover.\(UUID().uuidString.lowercased())", lease: "legacy")
            let change = GuardChange(key: ref.key, title: title, up: [up], down: [down])
            leases.append(.init(ref: ref, change: change, until: until, lastPing: Date(),
                                legacyAwakeRev: awakeRev, legacySleeperRev: sleeperRev))
        }

        if let awake = snapshot.awake {
            let until = IsoDate.parse(awake.until)
            if until == nil { WorkerLog.write("mc-guard: legacy awake deadline unreadable (\(awake.until)), lease has no deadline") }
            // Unknown state keeps the lease: its down puts sleep back.
            if PowerService.isSleepBlocked() != false {
                effect("Блокування сну", .init(run: GuardPrimitive.disableSleep.rawValue, args: ["1"]),
                       .init(run: GuardPrimitive.disableSleep.rawValue, args: ["0"]), until: until, awakeRev: snapshot.rev)
            } else {
                WorkerLog.write("mc-guard: legacy awake session found but sleep is not blocked, nothing to adopt")
            }
            if let shortcuts = awake.shortcuts {
                if let up = shortcuts.start, let down = shortcuts.stop {
                    effect("Команди сесії Awake", .init(run: GuardPrimitive.shortcut.rawValue, args: [up]),
                           .init(run: GuardPrimitive.shortcut.rawValue, args: [down]), until: until)
                } else if shortcuts.start != nil || shortcuts.stop != nil {
                    WorkerLog.write("mc-guard: legacy session shortcuts skipped (start or stop name missing)")
                }
                if legacy?.focusByAwake == true {
                    effect("Фокус «Сон»", .init(run: GuardPrimitive.shortcut.rawValue, args: [shortcuts.focusOn]),
                           .init(run: GuardPrimitive.shortcut.rawValue, args: [shortcuts.focusOff]), until: until)
                }
            } else if legacy?.focusByAwake == true {
                WorkerLog.write("mc-guard: legacy focus was on but the cache holds no shortcut names, focus not restored")
            }
        }
        if let sleeper = snapshot.sleeper {
            // The old Sleeper kept its fade only in memory: the volume it faded from is not in the cache, so a faded
            // volume cannot be put back. The lease only closes the session with the right event at the deadline.
            WorkerLog.write("mc-guard: legacy sleeper session adopted; its volume before the fade is unknown and cannot be restored")
            effect("Таймер Sleeper", .init(run: GuardPrimitive.cancelSleep.rawValue), .init(run: GuardPrimitive.cancelSleep.rawValue),
                   until: IsoDate.parse(sleeper.sleepAt), sleeperRev: snapshot.rev)
        }
        return (leases, events)
    }
}
