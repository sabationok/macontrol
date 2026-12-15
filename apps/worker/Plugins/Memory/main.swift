import Darwin
import Foundation

private let manifest = PluginHello(id: "memory", version: "1.0.0", protocol: PluginHello.protocolVersion, lifetime: .worker)

private struct MemoryPlan: Decodable {
    let fastMs: Int?
    let fullMs: Int?
    let watch: [String]?
    let spike: String?

    var fast: Int { fastMs ?? 5_000 }
    var full: Int { fullMs ?? 15_000 }
    var targets: [String] { Array(Set(watch ?? [])) }

    var isValid: Bool {
        (1_000...300_000).contains(fast) && (fast...300_000).contains(full)
            && (watch ?? []).count <= 32
            && targets.allSatisfy { !$0.isEmpty && $0.utf8.count <= 1024 }
            && (spike?.utf8.count ?? 0) <= 64
    }
}

private final class MemoryPlugin {
    private let sensor = MemoryService()
    private let timer = DispatchSource.makeTimerSource(queue: .main)
    private var plan = MemoryPlan(fastMs: nil, fullMs: nil, watch: nil, spike: nil)
    private var lastFast: DispatchTime?
    private var lastFull: DispatchTime?
    private var lastSpike: String?
    private var watchChanged = false
    private var started = false

    func handle(_ line: JSONLine) {
        switch line.type {
        case "hello":
            guard !started else { return }
            started = true
            manifest.send()
            timer.setEventHandler { [weak self] in self?.sample() }
            timer.resume()
        case "plugin.config":
            guard started, line.data["id"] as? String == manifest.id,
                  let config = line.data["config"] as? [String: Any],
                  let bytes = try? JSONSerialization.data(withJSONObject: config),
                  let next = try? JSONDecoder().decode(MemoryPlan.self, from: bytes), next.isValid else {
                let error = "invalid memory.plan"
                logToStderr("mc-memory", error)
                JSONLine.send("plugin.error", ["error": error], to: STDOUT_FILENO)
                return
            }
            watchChanged = watchChanged || Set(next.targets) != Set(plan.targets)
            plan = next
            schedule()
        default:
            break
        }
    }

    private var pendingSpike: Bool {
        plan.spike != nil && plan.spike != lastSpike
    }

    private func schedule() {
        let now = DispatchTime.now()
        let fastAt = lastFast.map { $0 + .milliseconds(plan.fast) } ?? now
        let fullAt = lastFull.map { $0 + .milliseconds(plan.full) } ?? now
        timer.schedule(deadline: pendingSpike || watchChanged ? now : min(fastAt, fullAt))
    }

    private func sample() {
        let now = DispatchTime.now()
        let fullDue = pendingSpike || watchChanged || lastFull.map { $0 + .milliseconds(plan.full) <= now } != false
        let sampledAt = Date().ISO8601Format(Date.ISO8601FormatStyle(includingFractionalSeconds: true))
        var totals = sensor.totals()
        totals["sampledAt"] = sampledAt
        if fullDue {
            let detail = sensor.full(watch: plan.targets, spike: pendingSpike ? plan.spike : nil)
            if let spike = plan.spike { lastSpike = spike }
            watchChanged = false
            totals["watch"] = sensor.watchedBytes(plan.targets)
            JSONLine.send("memory", totals.merging(detail) { current, _ in current }, to: STDOUT_FILENO)
            lastFull = .now()
        } else {
            totals["watch"] = sensor.watchedBytes(plan.targets)
        }
        JSONLine.send("memory.fast", totals, to: STDOUT_FILENO)
        lastFast = .now()
        schedule()
    }
}

signal(SIGPIPE, SIG_IGN)
private let plugin = MemoryPlugin()
Thread.detachNewThread {
    JSONLine.read(from: .standardInput) { line in
        DispatchQueue.main.async { plugin.handle(line) }
    }
    exit(0)
}
dispatchMain()
