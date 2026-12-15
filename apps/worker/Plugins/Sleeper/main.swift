import Foundation

private struct SleeperPlan: Decodable {
    let rev: Int
    let sleepAt: String
    let earlyBattery: Int?
    let earlyHeat: String?
    let fadeSound: Bool

    var lease: String { String(rev) }
}

private final class SleeperPlugin {
    private let link = SessionLink("sleeper")
    private var plan: SleeperPlan?
    private var active = false
    private var requesting = false
    private var settled: Int?
    private var next = Date.distantPast
    private var fade = SleeperFade()
    /// A completed action keeps its fade until after macOS has had time to sleep.
    private var sleeping: String?

    func run() -> Never {
        link.onLine = { [weak self] in self?.receive($0) }
        link.run { self.tick() }
    }

    private func receive(_ line: JSONLine) {
        if let config = link.plan(SleeperPlan.self, from: line) {
            let previous = plan
            plan = config.session
            sweepOrphans()
            if previous?.rev == plan?.rev { return }
            if let previous {
                if plan == nil, sleeping != previous.lease { link.release("action", previous.lease) }
                link.release("timer", previous.lease)
                if sleeping != previous.lease { link.release("fade", previous.lease) }
            }
            active = false
            requesting = false
            fade = SleeperFade()
            next = .distantPast
            tick()
        } else if line.type == "guard.state" || line.type == "guard.leases" {
            sweepOrphans()
        } else if let plan, link.changed(line, "timer", plan.lease) {
            settled = plan.rev
            active = false
            link.release("fade", plan.lease)
        }
    }

    /// A respawned plugin starts with no memory: leases of its keys that belong to no current plan are released.
    /// The action and the fade of a Sleeper that just put the Mac to sleep leave on their own (`until`, delayed release).
    private func sweepOrphans() {
        link.sweep(current: plan?.lease, keeping: sleeping == nil ? [] : ["fade", "action"])
    }

    private func tick() {
        guard let plan, settled != plan.rev, !requesting, let sleepAt = IsoDate.parse(plan.sleepAt) else { return }
        let now = Date()
        guard now >= next || (active && now >= sleepAt) else { return }
        let left = sleepAt.timeIntervalSince(now)
        guard left > -60 else { return }
        if !active {
            requesting = true
            next = now.addingTimeInterval(5)
            let deadline = IsoDate.string(sleepAt.addingTimeInterval(60))
            link.apply("timer", plan.lease, options: ["until": deadline]) { [weak self] error in
                guard let self, self.plan?.rev == plan.rev, self.settled != plan.rev else { return }
                self.requesting = false
                self.active = error == nil
                if let error {
                    self.settled = plan.rev
                    self.link.notice(WorkerNotice(kind: "sleeperArm", reading: .read(), ok: false, error: error))
                } else { self.next = .distantPast; self.tick() }
            }
            return
        }
        next = now.addingTimeInterval(5)
        let reading = GuardReading.read()
        if left <= 0 {
            sleep(plan, "asleep", reading: reading)
        } else if !reading.power.onAC, let battery = reading.power.percent, let early = plan.earlyBattery, battery <= early {
            sleep(plan, "lowBattery", reading: reading)
        } else if reachesThermalLimit(reading.thermal, plan.earlyHeat) {
            sleep(plan, "overheat", reading: reading)
        } else {
            fade.update(link: link, lease: plan.lease, left: left, enabled: plan.fadeSound, until: sleepAt.addingTimeInterval(30))
        }
        if left > 0 && left < 5 { next = sleepAt }
    }

    private func sleep(_ plan: SleeperPlan, _ reason: String, reading: GuardReading) {
        guard let owner = link.ref("timer", plan.lease) else { return }
        let event = sessionEnd(rev: plan.rev, session: "sleeper", reason: reason, reading: reading)
        let deadline = IsoDate.string(Date().addingTimeInterval(15))
        requesting = true
        // The server can close its session from the event before this request's result arrives.
        sleeping = plan.lease
        link.apply("action", plan.lease, options: [
            "once": true, "until": deadline, "requires": owner, "completion": event.json,
        ]) { [weak self] error in
            guard let self else { return }
            if error == nil {
                self.settled = plan.rev
                self.link.release("fade", plan.lease, afterSeconds: 15)
            } else if self.sleeping == plan.lease {
                self.sleeping = nil
                if self.plan?.rev != plan.rev { self.link.release("fade", plan.lease) }
            }
            if self.plan?.rev == plan.rev { self.requesting = false }
        }
    }
}

SleeperPlugin().run()
