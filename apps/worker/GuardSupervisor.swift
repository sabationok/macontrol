import Darwin
import Foundation

/// The detached guard owns session state. The worker reconnects and relays it.
final class GuardSupervisor {
    private let store: GuardStore
    private let forward: (String, [String: Any]) -> Void
    private var peer: GuardPeer?
    private var launch: Process?
    private var stopFallback: Process?
    private var version: String?
    private var ready = false
    private var supportsLeases: Bool { ready && version.map { $0.compare(GuardPlugin.version, options: .numeric) != .orderedAscending } == true }
    private var failures = 0
    private var latestSnapshot: [String: Any]?
    private var pendingAcks = Set<String>()
    private var stopping = false
    private var stopped = false
    var onStopped: () -> Void = {}

    init(store: GuardStore, forward: @escaping (String, [String: Any]) -> Void) {
        self.store = store
        self.forward = forward
    }

    func connect() {
        guard peer == nil, !stopped, stopFallback == nil else { return }
        guard let fd = GuardSocket.open(store.socketURL) else {
            if stopping { requestStop() } else { startGuard() }
            retry("guard socket unavailable")
            return
        }
        let connection = GuardPeer(fd)
        peer = connection
        connection.read(receive: { [weak self, weak connection] line in
            guard let self, let connection, self.peer === connection else { return }
            self.receive(line, from: connection)
        }, ended: { [weak self, weak connection] in
            guard let self, let connection, self.peer === connection else { return }
            self.peer = nil
            self.ready = false
            if self.stopping && !self.stopped { self.requestStop() }
            self.retry("guard socket closed")
        })
        connection.send("hello", [:])
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self, weak connection] in
            guard let self, self.peer === connection, !self.ready else { return }
            connection?.disconnect()
        }
    }

    func configure(_ snapshot: [String: Any]) {
        guard !stopping else { return }
        latestSnapshot = snapshot
        if supportsLeases { peer?.send("guard.snapshot", snapshot) }
    }

    func command(_ type: String, _ data: [String: Any]) {
        guard !stopping, supportsLeases, let peer else {
            if let id = data["id"] as? String {
                forward("result", ["id": id, "ok": false, "error": "guard is unavailable"])
            }
            return
        }
        peer.send(type, data)
    }

    func ack(_ id: String) {
        guard pendingAcks.insert(id).inserted else { return }
        if ready, let peer { sendAck(id, to: peer) }
    }

    private func sendAck(_ id: String, to connection: GuardPeer) {
        connection.send("guardAck", ["id": id]) { [weak self] sent in
            if sent, let self, self.peer === connection { self.pendingAcks.remove(id) }
        }
    }

    func afterWrites(_ done: @escaping () -> Void) {
        if let peer { peer.afterWrites(done) } else { done() }
    }

    func emergencyStop() {
        guard !stopping else { return }
        beginStopping()
        requestStop()
    }

    private func beginStopping() {
        stopping = true
        // The guard or a synchronous worker action can stall the normal shutdown path.
        DispatchQueue.global().asyncAfter(deadline: .now() + (WorkerCli.stopWait - 2)) {
            _exit(EXIT_FAILURE)
        }
    }

    private func requestStop() {
        guard stopFallback == nil else { return }
        if ready, let peer {
            peer.send("guard.stop", [:])
            return
        }
        if let pid = store.readGuardPid(), WorkerHandover.isOurProcess(pid, named: GuardPlugin.executableName),
           kill(pid, WorkerCli.stopSignal) == 0 { return }
        do {
            let process = try GuardPlugin.launch(["--stop"])
            stopFallback = process
            DispatchQueue.global().async { [weak self] in
                process.waitUntilExit()
                DispatchQueue.main.async { [weak self] in
                    if process.terminationStatus != 0 { log("mc-guard --stop exited with status \(process.terminationStatus)") }
                    self?.didStop()
                }
            }
        } catch {
            log("cannot launch mc-guard --stop: \(error.localizedDescription)")
        }
    }

    private func didStop() {
        guard !stopped else { return }
        if !stopping { beginStopping() }
        stopped = true
        onStopped()
    }

    private func receive(_ line: JSONLine, from connection: GuardPeer) {
        if !ready {
            guard line.type == "hello", line.data["id"] as? String == "guard",
                  line.data["protocol"] as? Int == PluginHello.protocolVersion,
                  line.data["lifetime"] as? String == PluginHello.Lifetime.detached.rawValue,
                  let version = line.data["version"] as? String, !version.isEmpty else {
                connection.disconnect()
                return
            }
            self.version = version
            ready = true
            failures = 0
            for id in pendingAcks { sendAck(id, to: connection) }
            let pending = line.data["pending"] as? [[String: Any]] ?? []
            for event in pending { forward("guardEvent", event) }
            let pendingChanges = line.data["pendingChanges"] as? [[String: Any]] ?? []
            for event in pendingChanges { forward("guard.change", event) }
            forward("plugin.status", ["id": "guard", "state": "running", "version": version])
            if stopping {
                connection.send("guard.stop", [:])
            } else if supportsLeases {
                if let latestSnapshot { connection.send("guard.snapshot", latestSnapshot) }
                forward("guard.state", ["guard": line.data["guard"] ?? NSNull(), "leases": line.data["leases"] ?? [],
                                         "system": line.data["system"] ?? NSNull()])
            } else if GuardPlugin.version.compare(version, options: .numeric) == .orderedDescending {
                upgrade(from: connection, version: version)
            }
            return
        }

        switch line.type {
        case "guardEvent", "guard.change", "guard.leases", "result", "notice", "plugin.error": forward(line.type, line.data)
        case "guard.stopped":
            // A stop received directly by the guard also shuts down the worker.
            didStop()
        default: break
        }
    }

    private func upgrade(from connection: GuardPeer, version: String) {
        guard peer === connection, ready, !stopping else { return }
        startGuard(replacing: true)
        // The old guard may still have effects in flight, or the candidate may
        // have failed. Try again if this connection is still the active one.
        DispatchQueue.main.asyncAfter(deadline: .now() + 16) { [weak self, weak connection] in
            guard let connection, let self, self.version == version else { return }
            self.upgrade(from: connection, version: version)
        }
    }

    private func startGuard(replacing: Bool = false) {
        guard launch?.isRunning != true else { return }
        do {
            launch = try GuardPlugin.launch(replacing ? ["--replace"] : [])
        } catch {
            log("cannot launch mc-guard: \(error.localizedDescription)")
        }
    }

    private func retry(_ error: String) {
        guard !stopped, stopFallback == nil else { return }
        if version != nil {
            forward("plugin.status", ["id": "guard", "state": "crashed", "version": orNull(version), "error": error])
        }
        let delay = min(30, 1 << min(failures, 5))
        failures += 1
        DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(delay)) { [weak self] in self?.connect() }
    }
}
