import Foundation

/// The queue serializes effects, cache writes and events, including recovery after a crash mid-command.
final class GuardEngine: @unchecked Sendable {
    let queue = DispatchQueue(label: "macontrol.guard.leases")
    private let store: GuardStore
    private var cache: GuardLeaseCache
    private lazy var primitives: GuardPrimitives = {
        let made = GuardPrimitives(queue: queue)
        made.onApplied = { [unowned self] key, value in noteApplied(key, value) }
        return made
    }()
    /// Reports made before `send` was attached (a lost lease cache at init) go out as soon as it is.
    private var queuedReports: [String] = []
    var send: (String, [String: Any]) -> Void = { _, _ in } {
        didSet {
            let queued = queuedReports
            queuedReports = []
            for text in queued { send("plugin.error", ["id": "guard", "error": text]) }
        }
    }

    init(store: GuardStore) {
        self.store = store
        let loaded = store.loadLeases()
        cache = loaded.cache
        if let loss = loaded.loss {
            WorkerLog.write("mc-guard: \(loss)")
            queuedReports.append(loss)
        }
    }

    /// Logs and tells the server (`plugin.error`): a rejected snapshot or a dropped change must not pass silently.
    func report(_ text: String) {
        WorkerLog.write("mc-guard: \(text)")
        send("plugin.error", ["id": "guard", "error": text])
    }

    /// What the guard can read from the system. Shortcut effects (focus, session shortcuts), `display.off`, `screen.lock`
    /// and the scheduled sleep have no read: they are not reconciled.
    var systemReading: [String: Any] {
        ["sleepBlocked": orNull(PowerService.isSleepBlocked()), "volume": orNull(SoundService.volume())]
    }

    /// Owner rule (2026-12-10): after a restart or a wake the guard checks the system and the leases and brings them in line.
    /// A lease whose readable effect is missing is re-applied (or closed with an event); a changed value without a lease is
    /// put back only if the guard's own record says it changed it. Every correction is an event (reason `reconcile`).
    func reconcile(_ why: String = "start") {
        retryReconcileAt = nil
        tick()
        let now = Date()
        let ref = GuardLeaseRef(key: "guard.reconcile", lease: why)
        let sleepOn = GuardPrimitive.disableSleep.rawValue
        let holdsSleep: (GuardLease) -> Bool = { lease in
            lease.restoring == nil && lease.change.up.contains { $0.run == sleepOn && $0.args == ["1"] }
        }

        // An unreadable state (nil) changes nothing: no re-apply, no forgetting.
        let blocked = PowerService.isSleepBlocked()

        // 1. Leases: sleep block must be on while a lease holds it. One sleep-on run, not the whole `up` of every lease.
        if blocked == false {
            let holders = cache.leases.filter { holdsSleep($0) && $0.until.map { $0 > now } != false }
            if !holders.isEmpty {
                let result = primitives.run([.init(run: sleepOn, args: ["1"])], for: ref, restoring: false)
                for lease in holders {
                    record(lease.ref, lease.change.title, result.error == nil ? "reapplied" : "failed", "reconcile", error: result.error)
                    if result.error != nil { restore(lease.ref, reason: "recovery") }
                }
            }
        }

        // 2. System values the guard changed earlier and no lease covers any more.
        if blocked == true, cache.applied?[sleepOn] == "1", !cache.leases.contains(where: holdsSleep) {
            let result = primitives.run([.init(run: sleepOn, args: ["0"])], for: ref, restoring: true)
            record(ref, "Блокування сну", result.error == nil ? "restored" : "failed", "reconcile", error: result.error)
            // No lease carries this restore, so tick() retries the whole check.
            if result.error != nil { retryReconcileAt = Date().addingTimeInterval(30) }
        } else if blocked == false, cache.applied?[sleepOn] != nil {
            forget(sleepOn)
        }
        if let note = cache.applied?["volume"] {
            let parts = note.split(separator: ":").compactMap { Int($0) }
            let covered = cache.leases.contains { $0.restoring == nil && $0.change.up.contains { $0.run == GuardPrimitive.volume.rawValue } }
            if parts.count == 2, !covered {
                // Back only if the volume is still what the guard set: anything else was changed by hand and is left alone.
                if parts[1] >= 0, SoundService.volume().map({ abs($0 - parts[0]) <= 3 }) == true {
                    let result = primitives.run([.init(run: GuardPrimitive.volumeRestore.rawValue, args: [])], for: ref,
                                                restoring: true, previousVolume: parts[1])
                    record(ref, "Стишування звуку", result.error == nil ? "restored" : "failed", "reconcile", error: result.error)
                    if result.error != nil { retryReconcileAt = Date().addingTimeInterval(30); return }
                }
                forget("volume")
            } else if parts.count != 2 {
                forget("volume")
            }
        }
    }

    /// After a sleep no ping could arrive (the server slept too): the lease timeout starts again, then the system is checked.
    func wake() {
        let now = Date()
        for index in cache.leases.indices where cache.leases[index].restoring == nil && cache.leases[index].ref.lease != "legacy" {
            cache.leases[index].lastPing = now
        }
        store.saveLeases(cache)
        reconcile("wake")
    }

    private func forget(_ key: String) {
        guard cache.applied?[key] != nil else { return }
        cache.applied?[key] = nil
        store.saveLeases(cache)
    }

    private func noteApplied(_ key: String, _ value: String?) {
        guard cache.applied?[key] != value else { return }
        if cache.applied == nil { cache.applied = [:] }
        cache.applied?[key] = value
        store.saveLeases(cache)
    }

    func importLegacy() {
        guard cache.importedLegacy != true else { return }
        let legacy = LegacyGuardMigration.read(store)
        let before = cache
        cache.sessions.append(contentsOf: legacy.events)
        cache.leases.append(contentsOf: legacy.leases)
        cache.importedLegacy = true
        // Marked as imported only once it is on disk: otherwise the next start imports again.
        guard store.saveLeases(cache) else {
            cache = before
            return report("legacy guard cache could not be imported: cannot persist leases")
        }
        tick()
    }

    var canHandOver: Bool { primitives.canHandOver }
    var state: [String: Any] {
        ["guard": orNull(cache.snapshot.flatMap(jsonObject)), "leases": activeLeases, "system": systemReading,
         "pending": cache.sessions.map(\.json), "pendingChanges": cache.pending.compactMap(jsonObject)]
    }

    private var activeLeases: [[String: Any]] {
        cache.leases.filter { $0.restoring == nil }.map(\.json)
    }

    func configure(_ snapshot: GuardSnapshot) {
        guard (5...60).contains(snapshot.timeout) else { return report("guard snapshot rejected: timeout \(snapshot.timeout) is outside 5...60") }
        guard Set(snapshot.changes.map(\.key)).count == snapshot.changes.count else { return report("guard snapshot rejected: duplicate change keys") }
        var timeouts: [String: Int] = [:]
        for (key, value) in snapshot.timeouts {
            let bounded = min(max(value, 2), 60)
            if bounded != value { report("guard timeout \(key) = \(value) is outside 2...60, using \(bounded)") }
            timeouts[key] = bounded
        }
        // Keep valid declarations usable even if one command comes from a newer guard.
        var valid: [GuardChange] = []
        for change in snapshot.changes {
            if change.key.range(of: #"\A[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+\z"#, options: .regularExpression) != nil,
               (change.up + change.down).allSatisfy(GuardPrimitive.validates) {
                valid.append(change)
            } else {
                report("guard change dropped (invalid key or command): \(change.key)")
            }
        }
        cache.snapshot = GuardSnapshot(changes: valid, timeout: snapshot.timeout, timeouts: timeouts)
        store.saveLeases(cache)
        tick()
    }

    func ping() {
        let now = Date()
        tick(now)
        for index in cache.leases.indices where cache.leases[index].restoring == nil && cache.leases[index].ref.lease != "legacy" {
            cache.leases[index].lastPing = now
        }
        store.saveLeases(cache)
    }

    func apply(_ request: GuardApply) -> String? {
        if let mismatch = completionMismatch(request.completion, request.ref) { return mismatch }
        tick()
        guard !request.lease.isEmpty, request.lease.utf8.count <= 100,
              let declared = cache.snapshot?.changes.first(where: { $0.key == request.key }) else {
            return "unknown guard change: \(request.key)"
        }
        if let terminal = cache.finished.last(where: { $0.ref == request.ref }) {
            if terminal.once == true && request.once == true && terminal.reason != "emergencyStop" {
                if terminal.error == nil, let event = request.completion { sessionEvent(event) }
                return terminal.error
            }
            return terminal.error ?? "guard lease already ended: \(terminal.reason)"
        }
        if let required = request.requires {
            guard required.key != request.key, required.key.split(separator: ".").first == request.key.split(separator: ".").first,
                  cache.leases.contains(where: { $0.ref == required && $0.restoring == nil }) else {
                return "required guard lease is inactive"
            }
        }
        var until: Date?
        if let text = request.until {
            guard let date = IsoDate.parse(text), date > Date() else { return "guard lease deadline has passed" }
            until = date
        }
        let existing = cache.leases.first { $0.ref.key == request.key }
        var change = existing.flatMap { $0.ref == request.ref ? $0.change : nil } ?? declared
        if let volume = request.volume {
            guard (0...100).contains(volume.up), (0...100).contains(volume.down),
                  change.up.map(\.run) == [GuardPrimitive.volume.rawValue],
                  [[GuardPrimitive.volume.rawValue], [GuardPrimitive.volumeRestore.rawValue]].contains(change.down.map(\.run)) else {
                return "invalid guard volume"
            }
            change = GuardChange(key: change.key, title: change.title,
                                 up: [.init(run: GuardPrimitive.volume.rawValue, args: [String(volume.up)])],
                                 down: existing?.ref == request.ref || change.down.map(\.run) == [GuardPrimitive.volumeRestore.rawValue]
                                    ? change.down : [.init(run: GuardPrimitive.volume.rawValue, args: [String(volume.down)])],
                                 timeout: change.timeout)
        }
        if let existing {
            guard existing.restoring == nil else {
                // A shortcut-only failure of down is bounded (see `restore`): it must not block this key for good.
                guard existing.failedRestore == true, existing.restoreAttempts != nil else { return "guard change is restoring" }
                cache.leases.removeAll { $0.ref == existing.ref }
                finish(existing.ref, reason: existing.restoring ?? "recovery", error: "shortcut did not run", once: false)
                store.saveLeases(cache)
                return apply(request)
            }
            if existing.ref == request.ref {
                if request.reapply != true && request.volume == nil {
                    if let event = request.completion { sessionEvent(event) }
                    return nil
                }
            } else if request.transfer == true, existing.change == change {
                guard let next = Int(request.lease), let previousRevision = Int(existing.ref.lease), next > previousRevision else {
                    return "stale guard lease"
                }
                let previous = cache
                finish(existing.ref, reason: "release", error: nil, once: false)
                cache.leases.removeAll { $0.ref == existing.ref }
                for index in cache.leases.indices where cache.leases[index].parent == existing.ref {
                    cache.leases[index].parent = request.ref
                    cache.leases[index].until = until
                }
                cache.leases.append(.init(ref: request.ref, change: change, until: until, lastPing: existing.lastPing,
                                          parent: request.follow == true ? request.requires : nil, reusable: request.reusable))
                guard store.saveLeases(cache) else {
                    cache = previous
                    return "cannot persist guard lease"
                }
                record(request.ref, change.title, "applied", "apply")
                return nil
            } else {
                return "guard change already has an active lease"
            }
        }
        if existing == nil, let legacy = legacyLease(matching: declared) {
            let previous = cache
            cache.leases.removeAll { $0.ref == legacy.ref }
            cache.leases.append(.init(ref: request.ref, change: change, until: until, lastPing: Date(),
                                      parent: request.follow == true ? request.requires : nil, reusable: request.reusable))
            guard store.saveLeases(cache) else {
                cache = previous
                return "cannot persist guard lease"
            }
            record(request.ref, change.title, "applied", "apply")
            return nil
        }
        return execute(request, change: change, until: until, existing: existing)
    }

    private func execute(_ request: GuardApply, change: GuardChange, until: Date?, existing: GuardLease?) -> String? {
        let previous = cache
        let now = Date()
        cache.leases.removeAll { $0.ref == request.ref }
        cache.leases.append(.init(ref: request.ref, change: change, until: until ?? existing?.until,
                                  lastPing: existing?.lastPing ?? now, restoring: "recovery",
                                  volume: request.volume?.up ?? existing?.volume,
                                  parent: request.follow == true ? request.requires : existing?.parent,
                                  reusable: request.reusable ?? existing?.reusable, once: request.once ?? existing?.once,
                                  previousVolume: existing?.previousVolume))
        guard store.saveLeases(cache) else {
            cache = previous
            return "cannot persist guard lease"
        }

        // Remember the volume before `up` changes it: `volume.restore` puts it back (kept in the lease, survives a restart).
        if change.up.contains(where: { $0.run == GuardPrimitive.volume.rawValue }),
           let index = cache.leases.firstIndex(where: { $0.ref == request.ref }), cache.leases[index].previousVolume == nil {
            cache.leases[index].previousVolume = SoundService.volume()
            store.saveLeases(cache)
        }
        let previousVolume = cache.leases.first { $0.ref == request.ref }?.previousVolume
        let error = primitives.run(change.up, for: request.ref, restoring: false, previousVolume: previousVolume).error
        if error != nil || (request.once == true && change.down.isEmpty) {
            if request.once == true && change.down.isEmpty {
                cache.leases.removeAll { $0.ref == request.ref }
                finish(request.ref, reason: "apply", error: error, once: true)
            } else {
                _ = restore(request.ref, reason: "recovery")
            }
        } else if let index = cache.leases.firstIndex(where: { $0.ref == request.ref }) {
            cache.leases[index].restoring = nil
        }
        let completion = error == nil ? request.completion : nil
        record(request.ref, change.title, error == nil ? "applied" : "failed", "apply", error: error, completion: completion)
        return error
    }

    /// A session event may only come with the lease of its own session: `awake.*` for `awake`, `sleep.*` for `sleeper`,
    /// and the event's `rev` is the lease it is sent with.
    private func completionMismatch(_ event: GuardEvent?, _ ref: GuardLeaseRef) -> String? {
        guard let event else { return nil }
        let session = ref.key.hasPrefix("awake.") ? "awake" : ref.key.hasPrefix("sleep.") ? "sleeper" : nil
        return event.session == session && String(event.rev) == ref.lease ? nil : "completion does not match the lease \(ref.key)"
    }

    func release(_ request: GuardRelease) -> String? {
        if let mismatch = completionMismatch(request.completion, request.ref) { return mismatch }
        let declared = cache.snapshot?.changes.first { $0.key == request.key }
        guard declared != nil || cache.leases.contains(where: { $0.ref == request.ref }) else {
            return "unknown guard change: \(request.key)"
        }
        if let delay = request.afterSeconds {
            guard (1...60).contains(delay), request.completion == nil else { return "invalid guard release delay" }
            guard let index = cache.leases.firstIndex(where: { $0.ref == request.ref }) else { return nil }
            let at = Date().addingTimeInterval(Double(delay))
            cache.leases[index].deferredRelease = min(at, cache.leases[index].deferredRelease ?? at)
            return store.saveLeases(cache) ? nil : "cannot persist delayed release"
        }
        if !cache.leases.contains(where: { $0.ref == request.ref }) {
            if !cache.leases.contains(where: { $0.ref.key == request.key }),
               let declared, let legacy = legacyLease(matching: declared) {
                return restore(legacy.ref, reason: "release", completion: request.completion)
            }
            if let event = request.completion { sessionEvent(event) }
            return nil
        }
        return restore(request.ref, reason: "release", completion: request.completion)
    }

    @discardableResult
    private func restore(_ ref: GuardLeaseRef, reason: String, completion: GuardEvent? = nil) -> String? {
        guard let index = cache.leases.firstIndex(where: { $0.ref == ref }) else { return nil }
        let lease = cache.leases[index]
        let reason = reason == "emergencyStop" ? reason : (lease.restoring ?? reason)
        cache.leases[index].restoring = reason
        if !store.saveLeases(cache) { report("cannot persist the restore of \(ref.key); the change may be restored again after a crash") }
        let changedVolume = lease.restoring != "recovery" && lease.volume.map { target in
            SoundService.volume().map { abs($0 - target) > 3 } ?? false
        } == true
        let outcome = changedVolume ? GuardPrimitives.Result()
            : primitives.run(lease.change.down, for: ref, restoring: true, previousVolume: lease.previousVolume)
        if let error = outcome.error {
            let attempts = (lease.restoreAttempts ?? 0) + 1
            if outcome.soft {
                // Only a shortcut or a volume change failed (a deleted shortcut, an output without volume): retry with backoff, then give up and tell the owner.
                if attempts >= Self.shortcutRestoreLimit {
                    cache.leases.remove(at: index)
                    finish(ref, reason: reason, error: error, once: false)
                    record(ref, lease.change.title, "failed", reason,
                           error: "Не вдалося повернути зміну \(attempts) разів, її залишено як є: \(error)")
                    for child in cache.leases where child.parent == ref { restore(child.ref, reason: reason) }
                    return error
                }
                cache.leases[index].restoreAttempts = attempts
                cache.leases[index].failedRestore = true
                cache.leases[index].retryAt = Date().addingTimeInterval(min(300, 30 * pow(2, Double(attempts - 1))))
                if lease.failedRestore != true { record(ref, lease.change.title, "failed", reason, error: error) }
                else { store.saveLeases(cache) }
                return error
            }
            // pmset and the rest keep retrying: the Mac must not stay without sleep.
            cache.leases[index].failedRestore = true
            cache.leases[index].retryAt = Date().addingTimeInterval(30)
            if lease.failedRestore != true { record(ref, lease.change.title, "failed", reason, error: error) }
            else { store.saveLeases(cache) }
            return error
        }
        cache.leases.remove(at: index)
        // Explicit release of a toggle (such as focus when the lid opens) lets it be applied again.
        if reason != "release" || lease.reusable != true { finish(ref, reason: reason, error: nil, once: lease.once == true && reason != "recovery") }
        record(ref, lease.change.title, "released", reason, completion: completion)
        for child in cache.leases where child.parent == ref { restore(child.ref, reason: reason) }
        for (rev, session) in [(lease.legacyAwakeRev, "awake"), (lease.legacySleeperRev, "sleeper")] {
            guard let rev else { continue }
            sessionEvent(GuardEvent(rev: rev, id: UUID().uuidString.lowercased(), at: IsoDate.string(Date()),
                                    session: session, event: "ended", reason: Self.endReason(reason),
                                    battery: nil, thermal: "nominal", ok: true, error: nil))
        }
        return nil
    }

    private static let shortcutRestoreLimit = 3

    /// The reason the server understands (`guardReasonText`): a deadline is the timer, a lost server or stop is an interruption.
    private static func endReason(_ reason: String) -> String {
        switch reason {
        case "until": return "timer"
        case "emergencyStop": return reason
        default: return "interrupted"
        }
    }

    /// A failed reconcile restore has no lease to retry it: tick() runs the check again after this time.
    private var retryReconcileAt: Date?

    func tick(_ now: Date = Date()) {
        if let at = retryReconcileAt, at <= now { reconcile("retry") }
        for lease in cache.leases {
            if let reason = lease.restoring {
                if lease.retryAt.map({ $0 <= now }) != false { restore(lease.ref, reason: reason) }
                continue
            }
            if let parent = lease.parent,
               !cache.leases.contains(where: { $0.ref == parent && $0.restoring == nil }) {
                restore(lease.ref, reason: "recovery")
                continue
            }
            if let until = lease.until, now >= until {
                restore(lease.ref, reason: "until")
                continue
            }
            if let releaseAt = lease.deferredRelease, now >= releaseAt {
                restore(lease.ref, reason: "release")
                continue
            }
            let minutes = lease.change.timeout.flatMap { cache.snapshot?.timeouts[$0] } ?? cache.snapshot?.timeout ?? 10
            if now.timeIntervalSince(lease.lastPing) >= Double(minutes) * 60 { restore(lease.ref, reason: "timeout") }
        }
    }

    func stop() -> Bool {
        var ok = true
        for lease in cache.leases {
            if restore(lease.ref, reason: "emergencyStop") != nil { ok = false }
        }
        return ok
    }

    private func sessionEvent(_ event: GuardEvent) {
        guard !cache.sessions.contains(where: { $0.id == event.id }) else { return }
        cache.sessions.append(event)
        if store.saveLeases(cache) { send("guardEvent", event.json) }
    }

    func ack(_ id: String) {
        cache.sessions.removeAll { $0.id == id }
        cache.pending.removeAll { $0.id == id }
        store.saveLeases(cache)
    }

    private func legacyLease(matching declared: GuardChange) -> GuardLease? {
        cache.leases.first {
            $0.ref.lease == "legacy" && $0.restoring == nil && $0.change.up == declared.up && $0.change.down == declared.down
        }
    }

    private func finish(_ ref: GuardLeaseRef, reason: String, error: String?, once: Bool) {
        cache.finished.append(.init(ref: ref, reason: reason, error: error, once: once))
        if cache.finished.count > 2048 { cache.finished.removeFirst(cache.finished.count - 2048) }
    }

    private func record(_ ref: GuardLeaseRef, _ title: String, _ event: String, _ reason: String,
                        error: String? = nil, completion: GuardEvent? = nil) {
        let result = GuardChangeEvent(id: UUID().uuidString.lowercased(), at: IsoDate.string(Date()),
                                      key: ref.key, lease: ref.lease, title: title, event: event,
                                      reason: reason, ok: error == nil, error: error)
        cache.pending.append(result)
        let session = completion.flatMap { event in cache.sessions.contains(where: { $0.id == event.id }) ? nil : event }
        if let session { cache.sessions.append(session) }
        if store.saveLeases(cache) {
            if let session { send("guardEvent", session.json) }
            if let data = jsonObject(result) { send("guard.change", data) }
        }
        send("guard.leases", ["leases": activeLeases])
    }
}
