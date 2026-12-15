import Darwin
import Foundation

for name in [SIGPIPE, SIGINT, SIGHUP, SIGTERM, SIGUSR1] { signal(name, SIG_IGN) }

let store = GuardStore()
let stopOnly = CommandLine.arguments.dropFirst().first == "--stop"
let replacing = CommandLine.arguments.dropFirst().first == "--replace"
let files = FileManager.default

func fail(_ error: String) -> Never {
    WorkerLog.write("mc-guard: \(error)")
    exit(1)
}

do {
    try files.createDirectory(at: store.pluginsURL, withIntermediateDirectories: true,
                              attributes: [.posixPermissions: 0o700])
} catch {
    fail(error.localizedDescription)
}
guard chmod(store.pluginsURL.path, 0o700) == 0 else { fail("cannot set plugins directory permissions") }
let lock = open(store.lockURL.path, O_CREAT | O_RDWR | O_CLOEXEC, 0o600)
guard lock >= 0 else { fail("cannot open guard lock") }

// The outgoing guard owns the cache until it exits. Only the lock holder may
// open it for writes, publish guard.sock, or change power settings.
var outgoing: GuardPeer?
if flock(lock, LOCK_EX | LOCK_NB) != 0 {
    guard replacing || stopOnly else { exit(0) }
    if replacing, let fd = GuardSocket.open(store.socketURL) {
        let peer = GuardPeer(fd)
        outgoing = peer
        peer.send("guard.handover", ["version": GuardPlugin.version])
    }
    let deadline = Date().addingTimeInterval(stopOnly ? 18 : 15)
    while flock(lock, LOCK_EX | LOCK_NB) != 0 {
        if stopOnly {
            // A live guard may have consumed the request while this process waited.
            if store.loadStop() == nil { exit(0) }
            if let pid = store.readGuardPid(), WorkerHandover.isOurProcess(pid, named: GuardPlugin.executableName) {
                kill(pid, SIGUSR1)
            }
        }
        guard Date() < deadline else { fail("guard ownership timed out") }
        usleep(100_000)
    }
}
var engine = GuardEngine(store: store)
var worker: GuardPeer?
var handover: GuardPeer?
var stopping = false
var stopResult: [String: Any]?
var listener: DispatchSourceRead?
var relinquished = false
var checkingHandover = false
var epoch = 0

@Sendable
func emergencyStop(_ request: StopRequest?) {
    // The successor owns the cache and power settings after relinquishment.
    guard !relinquished, !stopping else { return }
    stopping = true
    let caller = request?.text
    let current = engine
    current.queue.async {
        let ok = current.stop()
        WorkerLog.write("mc-guard: emergency stop by \(caller ?? "signal"), restored \(ok)")
        DispatchQueue.main.async {
            if ok, let request { store.removeStop(ifOwnedBy: request) }
            if stopOnly { exit(ok ? 0 : 1) }
            let result: [String: Any] = ["ok": ok]
            stopResult = result
            worker?.send("guard.stopped", result)
            if worker == nil {
                stopping = false
                stopResult = nil
            }
        }
    }
}

if stopOnly {
    engine.queue.sync { engine.importLegacy() }
    guard let request = store.loadStop() else { exit(0) }
    emergencyStop(request)
    dispatchMain()
}

@Sendable
func receive(_ line: JSONLine, from peer: GuardPeer) {
    switch line.type {
    case "hello":
        guard !relinquished else { peer.disconnect(); return }
        if worker !== peer {
            worker?.disconnect()
            worker = peer
        }
        let current = engine
        current.queue.async {
            var data = current.state
            data["id"] = "guard"
            data["version"] = GuardPlugin.version
            data["protocol"] = PluginHello.protocolVersion
            data["lifetime"] = PluginHello.Lifetime.detached.rawValue
            let hello = data
            DispatchQueue.main.async {
                guard worker === peer, !relinquished else { return }
                peer.send("hello", hello)
                if let stopResult { peer.send("guard.stopped", stopResult) }
            }
        }
        // The worker waits for hello: answer first, then check the system (the corrections arrive as events).
        current.queue.async { current.reconcile("connect") }
    case "guard.handover":
        guard !relinquished, handover == nil, !stopping, let version = line.data["version"] as? String,
              version.compare(GuardPlugin.version, options: .numeric) == .orderedDescending else { return }
        handover = peer
        completeHandoverIfReady()
    case "guard.adopted":
        if relinquished && handover === peer { exit(0) }
    case "guard.snapshot", "guard.apply", "guard.release", "guard.ping", "guardAck":
        guard !relinquished, worker === peer, (!stopping || line.type == "guardAck") else { return }
        epoch += 1
        let current = engine
        current.queue.async { handle(line, in: current, peer: peer) }
    case "guard.stop":
        if worker === peer { emergencyStop(store.loadStop()) }
    default:
        break
    }
}

func handle(_ line: JSONLine, in engine: GuardEngine, peer: GuardPeer) {
    switch line.type {
    case "guard.snapshot":
        if let snapshot = decodeLine(GuardSnapshot.self, line.data) { engine.configure(snapshot) } else { engine.report("guard snapshot rejected: cannot be decoded") }
    case "guard.apply", "guard.release":
        guard let id = line.data["id"] as? String else { return }
        let error: String?
        if line.type == "guard.apply", let request = decodeLine(GuardApply.self, line.data) {
            error = engine.apply(request)
        } else if line.type == "guard.release", let request = decodeLine(GuardRelease.self, line.data) {
            error = engine.release(request)
        } else {
            error = "invalid guard lease request"
        }
        var result: [String: Any] = ["id": id, "ok": error == nil]
        if let error { result["error"] = error }
        peer.send("result", result)
    case "guard.ping":
        engine.ping()
    case "guardAck":
        if let id = line.data["id"] as? String { engine.ack(id) }
    default:
        break
    }
}

@Sendable
func completeHandoverIfReady() {
    guard !relinquished, handover != nil, !stopping, !checkingHandover, store.loadStop() == nil else { return }
    checkingHandover = true
    let current = engine
    let currentEpoch = epoch
    current.queue.async {
        let ready = current.canHandOver
        DispatchQueue.main.async {
            checkingHandover = false
            guard ready, epoch == currentEpoch, handover != nil, !stopping, !relinquished, store.loadStop() == nil else { return }
            relinquish()
        }
    }
}

func relinquish() {
    relinquished = true
    listener?.cancel()
    listener = nil
    try? files.removeItem(at: store.guardPidURL)
    try? files.removeItem(at: store.socketURL)
    // Keep this process alive until the successor confirms adoption. Neither
    // process changes disablesleep as part of transferring ownership.
    flock(lock, LOCK_UN)
}

func listenForWorkers() {
    // Stale socket entries are safe to remove under the ownership lock.
    try? files.removeItem(at: store.socketURL)
    guard let socket = GuardSocket.open(store.socketURL, listening: true) else { fail("cannot listen on guard.sock") }
    guard fcntl(socket, F_SETFL, O_NONBLOCK) == 0 else {
        close(socket)
        fail("cannot make guard listener nonblocking")
    }
    let source = DispatchSource.makeReadSource(fileDescriptor: socket, queue: .main)
    source.setCancelHandler { close(socket) }
    source.setEventHandler {
        guard !relinquished else { return }
        while true {
            let fd = accept(socket, nil, nil)
            if fd < 0 && errno == EINTR { continue }
            guard fd >= 0 else { return }
            var uid: uid_t = 0
            var gid: gid_t = 0
            guard getpeereid(fd, &uid, &gid) == 0, uid == geteuid(),
                  fcntl(fd, F_SETFL, 0) == 0 else { close(fd); continue }
            let peer = GuardPeer(fd)
            peer.read(receive: { receive($0, from: peer) }, ended: { peerEnded(peer) })
        }
    }
    listener = source
    store.writeGuardPid()
    source.resume()
}

func peerEnded(_ peer: GuardPeer) {
    if worker === peer {
        worker = nil
        if stopResult != nil {
            stopping = false
            stopResult = nil
        }
    }
    guard handover === peer else { return }
    handover = nil
    guard relinquished else { return }
    // A successor that exited before taking the lock leaves ownership here.
    // If someone holds the lock, their guard now owns the cache.
    guard flock(lock, LOCK_EX | LOCK_NB) == 0 else { exit(0) }
    engine = GuardEngine(store: store)
    attachEngineCallbacks()
    listenForWorkers()
    relinquished = false
    worker?.disconnect()
}

func attachEngineCallbacks() {
    engine.send = { type, data in
        DispatchQueue.main.async { if !relinquished { worker?.send(type, data) } }
    }
}

let stopSignal = DispatchSource.makeSignalSource(signal: SIGUSR1, queue: .main)
stopSignal.setEventHandler { emergencyStop(store.loadStop()) }
stopSignal.resume()
attachEngineCallbacks()
engine.queue.sync {
    engine.importLegacy()
    engine.reconcile()
}
listenForWorkers()
if let request = store.loadStop() { emergencyStop(request) }

let timer = DispatchSource.makeTimerSource(queue: .main)
var ticking = false
timer.schedule(deadline: .now(), repeating: .seconds(1))
var lastTick = (wall: Date(), uptime: ProcessInfo.processInfo.systemUptime)
timer.setEventHandler {
    guard !relinquished else { return }
    // `systemUptime` stands still while the Mac sleeps and the wall clock does not: a gap means a wake.
    let tickWall = Date(), tickUptime = ProcessInfo.processInfo.systemUptime
    let slept = tickWall.timeIntervalSince(lastTick.wall) - (tickUptime - lastTick.uptime) > 3
    lastTick = (tickWall, tickUptime)
    if slept, !stopping {
        let current = engine
        current.queue.async { current.wake() }
    }
    if let request = store.loadStop() { emergencyStop(request) }
    completeHandoverIfReady()
    guard !relinquished, !stopping, !checkingHandover, !ticking else { return }
    ticking = true
    let current = engine
    current.queue.async {
        current.tick()
        DispatchQueue.main.async { ticking = false }
    }
}
timer.resume()
if let outgoing {
    outgoing.send("guard.adopted", [:])
    outgoing.afterWrites { outgoing.disconnect() }
}
dispatchMain()
