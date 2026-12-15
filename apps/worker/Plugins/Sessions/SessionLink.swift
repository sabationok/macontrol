import Darwin
import Foundation

struct SessionPlan<Session: Decodable>: Decodable {
    let rev: Int
    let session: Session?
    let keys: [String: String]
}

final class SessionLink {
    private let manifest: PluginHello
    private var revision = 0
    private var keys: [String: String] = [:]
    private var pending: [String: (String?) -> Void] = [:]
    /// The guard's leases as last reported, and when a release for one was last sent (a sweep is not repeated within 30 s).
    private var leases: [(key: String, lease: String)] = []
    private var swept: [String: Date] = [:]
    var onLine: (JSONLine) -> Void = { _ in }

    init(_ id: String) {
        manifest = PluginHello(id: id, version: "1.0.0", protocol: PluginHello.protocolVersion, lifetime: .worker)
    }

    func run(tick: @escaping () -> Void) -> Never {
        signal(SIGPIPE, SIG_IGN)
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now(), repeating: .seconds(1))
        timer.setEventHandler(handler: tick)
        timer.resume()
        Thread.detachNewThread { [self] in
            JSONLine.read(from: .standardInput) { line in
                DispatchQueue.main.async { self.receive(line) }
            }
            exit(0)
        }
        dispatchMain()
    }

    func plan<Session>(_ type: Session.Type, from line: JSONLine) -> SessionPlan<Session>? {
        guard line.type == "plugin.config", line.data["id"] as? String == manifest.id,
              let data = line.data["config"] as? [String: Any],
              let plan = decodeLine(SessionPlan<Session>.self, data), plan.rev >= revision else { return nil }
        revision = plan.rev
        keys = plan.keys
        return plan
    }

    /// Releases every lease of this plugin's own keys that is not `current` (all of them when `current` is nil), except the
    /// named changes that `transfer` takes over by themselves. A respawned plugin has no memory of what its predecessor held.
    func sweep(current: String?, keeping kept: Set<String> = []) {
        let now = Date()
        swept = swept.filter { entry in leases.contains { "\($0.key)|\($0.lease)" == entry.key } && now.timeIntervalSince(entry.value) < 30 }
        for (name, key) in keys where !kept.contains(name) {
            for held in leases where held.key == key && held.lease != current && swept["\(held.key)|\(held.lease)"] == nil {
                swept["\(held.key)|\(held.lease)"] = now
                release(name, held.lease)
            }
        }
    }

    private func readLeases(_ line: JSONLine) {
        let list = line.data["leases"] as? [[String: Any]] ?? []
        leases = list.compactMap { item in
            guard let key = item["key"] as? String, let lease = item["lease"] as? String else { return nil }
            return (key, lease)
        }
    }

    func ref(_ name: String, _ lease: String) -> [String: Any]? {
        keys[name].map { ["key": $0, "lease": lease] }
    }

    func changed(_ line: JSONLine, _ name: String, _ lease: String) -> Bool {
        line.type == "guard.change" && line.data["key"] as? String == keys[name]
            && line.data["lease"] as? String == lease && line.data["event"] as? String != "applied"
            && line.data["reason"] as? String != "release"
    }

    func apply(_ name: String, _ lease: String, options: [String: Any] = [:],
               result: ((String?) -> Void)? = nil) {
        command("guard.apply", name, lease, options: options, result: result)
    }

    func release(_ name: String, _ lease: String, completion: GuardEvent? = nil, afterSeconds: Int? = nil,
                 result: ((String?) -> Void)? = nil) {
        var options: [String: Any] = [:]
        if let completion { options["completion"] = completion.json }
        if let afterSeconds { options["afterSeconds"] = afterSeconds }
        command("guard.release", name, lease, options: options, result: result)
    }

    func notice(_ notice: WorkerNotice) { send("notice", notice.json) }

    private func receive(_ line: JSONLine) {
        switch line.type {
        case "hello":
            manifest.send()
        case "result":
            guard let id = line.data["id"] as? String else { return }
            pending.removeValue(forKey: id)?(line.data["ok"] as? Bool == true ? nil : (line.data["error"] as? String ?? "guard failed"))
        case "guard.state", "guard.leases":
            readLeases(line)
            onLine(line)
        default:
            onLine(line)
        }
    }

    private func command(_ type: String, _ name: String, _ lease: String, options: [String: Any],
                         result: ((String?) -> Void)?) {
        guard var data = ref(name, lease) else { result?("undeclared session change"); return }
        let id = UUID().uuidString.lowercased()
        data["id"] = id
        data.merge(options) { _, value in value }
        if let result {
            pending[id] = result
            DispatchQueue.main.asyncAfter(deadline: .now() + 18) { [weak self] in
                self?.pending.removeValue(forKey: id)?("guard did not answer")
            }
        }
        send(type, data)
    }

    private func send(_ type: String, _ data: [String: Any]) {
        JSONLine.send(type, data, to: STDOUT_FILENO)
    }
}

func reachesThermalLimit(_ thermal: String, _ limit: String?) -> Bool {
    switch limit {
    case "serious": thermal == "serious" || thermal == "critical"
    case "critical": thermal == "critical"
    default: false
    }
}

func sessionEnd(rev: Int, session: String, reason: String, reading: GuardReading) -> GuardEvent {
    GuardEvent(rev: rev, id: "\(session)-\(rev)-ended", at: IsoDate.string(Date()), session: session,
               event: "ended", reason: reason, battery: reading.power.percent, thermal: reading.thermal,
               ok: true, error: nil)
}
