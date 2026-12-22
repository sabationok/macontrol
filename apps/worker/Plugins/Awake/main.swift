import Foundation

private struct AwakePlan: Decodable {
    struct DisplayOff: Decodable {
        let ac: Int?
        let battery: Int?
    }

    let rev: Int
    let until: String
    let batteryStop: Int?
    let thermalStop: String?
    let displayOff: DisplayOff
    let lockOnLidClose: Bool
    /// Optional so a plan from an older server still decodes.
    let pauseOnLidClose: Bool?
    let batteryWarn: Int?

    var lease: String { String(rev) }
}

private final class AwakePlugin {
    private let link = SessionLink("awake")
    private var plan: AwakePlan?
    private var active = false
    private var previousLease: String?
    private var requesting = false
    private var settled: Int?
    private var last: GuardReading?
    private var dimmer = IdleDisplayDimmer()
    private var batteryWarned = false
    private var began = Date()
    private var nextRead = Date.distantPast
    private var nextLid = Date.distantPast
    private var nextApply = Date.distantPast

    func run() -> Never {
        link.onLine = { [weak self] in self?.receive($0) }
        link.run { self.tick() }
    }

    private func receive(_ line: JSONLine) {
        if let config = link.plan(AwakePlan.self, from: line) {
            let previous = plan
            plan = config.session
            sweepOrphans()
            if previous?.rev == plan?.rev { return }
            active = false
            requesting = false
            if let previous {
                if plan == nil {
                    // The server closed the session: the plugin owns its `awake.*` leases and returns them itself.
                    releaseToggles(previous)
                    link.release("sleep", previous.lease)
                    if let previousLease { link.release("sleep", previousLease) }
                    previousLease = nil
                } else { previousLease = previous.lease }
            }
            began = Date()
            nextApply = .distantPast
            nextRead = .distantPast
            nextLid = .distantPast
            batteryWarned = false
            dimmer = IdleDisplayDimmer()
            tick()
        } else if line.type == "guard.state" || line.type == "guard.leases" {
            sweepOrphans()
        } else if let plan, link.changed(line, "sleep", plan.lease) {
            settled = plan.rev
            active = false
            releaseToggles(plan)
        }
    }

    /// A respawned plugin starts with no memory: leases of its keys that belong to no current plan are released.
    /// With a plan, its own changes are taken over by `transfer`, so only a closed session sweeps them all.
    private func sweepOrphans() {
        link.sweep(current: plan?.lease, keeping: plan == nil ? [] : ["sleep", "shortcuts", "focus"])
    }

    private func tick() {
        guard let plan, settled != plan.rev, let until = IsoDate.parse(plan.until) else { return }
        let now = Date()
        if now >= until {
            if active { end(plan, "timer", reading: last ?? .read()) }
            return
        }
        if !active {
            if now >= nextApply { acquire(plan, reapply: false) }
            return
        }
        if now >= nextRead {
            nextRead = now.addingTimeInterval(5)
            observe(.read(), plan: plan)
        } else if now >= nextLid {
            nextLid = now.addingTimeInterval(min(5, 1 + floor(now.timeIntervalSince(began) / 120)))
            if let last, ClamshellService.isClosed() != last.lidClosed { observe(.read(), plan: plan) }
        }
        if active, dimmer.shouldTurnOff(limit: last?.power.onAC == false ? plan.displayOff.battery : plan.displayOff.ac) {
            momentary("displayOff", under: plan)
        }
    }

    private func acquire(_ plan: AwakePlan, reapply: Bool) {
        guard !requesting else { return }
        requesting = true
        nextApply = Date().addingTimeInterval(reapply ? 60 : 5)
        link.apply("sleep", plan.lease, options: ["until": plan.until, "transfer": true, "reapply": reapply]) { [weak self] error in
            guard let self, self.plan?.rev == plan.rev, self.settled != plan.rev else { return }
            self.requesting = false
            if reapply {
                self.link.notice(WorkerNotice(kind: "sleepBlock", reading: self.last ?? .read(), ok: error == nil, error: error))
            } else if let error {
                // The apply is all-or-nothing in the guard: an older lease stays as it was. The server closes the
                // session on this notice, and the plan going away releases both leases above.
                self.settled = plan.rev
                self.link.notice(WorkerNotice(kind: "sleepBlock", reading: .read(), ok: false, error: error))
            } else {
                self.active = true
                self.link.apply("shortcuts", plan.lease, options: self.toggleOptions(plan))
                let reading = GuardReading.read()
                self.last = reading
                if !reading.lidClosed, let previousLease = self.previousLease {
                    self.link.release("focus", previousLease)
                }
                self.previousLease = nil
                self.focus(plan, closed: reading.lidClosed)
            }
        }
    }

    private func observe(_ reading: GuardReading, plan: AwakePlan) {
        let previous = last
        last = reading
        let battery = reading.power.onAC ? nil : reading.power.percent
        if let battery, let stop = plan.batteryStop, battery <= stop { end(plan, "lowBattery", reading: reading); return }
        if reachesThermalLimit(reading.thermal, plan.thermalStop) { end(plan, "overheat", reading: reading); return }
        if !reading.sleepBlocked, Date() >= nextApply { acquire(plan, reapply: true) }
        guard let previous else { return }
        if reading.source != previous.source && reading.source != "unknown" && previous.source != "unknown" {
            link.notice(WorkerNotice(kind: "power", reading: reading))
        }
        if let battery, let warn = plan.batteryWarn, battery <= warn {
            if !batteryWarned {
                batteryWarned = true
                link.notice(WorkerNotice(kind: "batteryLow", reading: reading))
            }
        } else if battery == nil {
            batteryWarned = false
        }
        if reading.thermal != previous.thermal && reading.thermal != "critical" {
            link.notice(WorkerNotice(kind: "thermal", reading: reading))
        }
        if reading.lidClosed != previous.lidClosed {
            // Pause first: sound stops even when the lock fails.
            if reading.lidClosed && plan.pauseOnLidClose == true {
                momentary("lidPause", under: plan) { [weak self] error in
                    self?.link.notice(WorkerNotice(kind: "lidPause", reading: reading, ok: error == nil, error: error))
                }
            }
            if reading.lidClosed && plan.lockOnLidClose {
                momentary("lidLock", under: plan) { [weak self] error in
                    self?.link.notice(WorkerNotice(kind: "lidLock", reading: reading, ok: error == nil, error: error))
                }
            }
            focus(plan, closed: reading.lidClosed)
        }
    }

    private func momentary(_ name: String, under plan: AwakePlan, result: ((String?) -> Void)? = nil) {
        guard let owner = link.ref("sleep", plan.lease) else { return }
        link.apply(name, UUID().uuidString, options: ["once": true, "requires": owner], result: result)
    }

    private func toggleOptions(_ plan: AwakePlan) -> [String: Any] {
        var options: [String: Any] = ["until": plan.until, "transfer": true, "follow": true]
        options["requires"] = link.ref("sleep", plan.lease)
        return options
    }

    private func focus(_ plan: AwakePlan, closed: Bool) {
        if closed {
            var options = toggleOptions(plan)
            options["reusable"] = true
            link.apply("focus", plan.lease, options: options)
        } else {
            link.release("focus", plan.lease)
        }
    }

    private func releaseToggles(_ plan: AwakePlan) {
        link.release("focus", plan.lease)
        link.release("shortcuts", plan.lease)
    }

    private func end(_ plan: AwakePlan, _ reason: String, reading: GuardReading) {
        guard active else { return }
        active = false
        settled = plan.rev
        let event = sessionEnd(rev: plan.rev, session: "awake", reason: reason, reading: reading)
        link.release("sleep", plan.lease, completion: event) { [weak self] error in
            guard error != nil, let self, self.plan?.rev == plan.rev else { return }
            self.settled = nil
            self.active = true
        }
        releaseToggles(plan)
    }
}

AwakePlugin().run()
