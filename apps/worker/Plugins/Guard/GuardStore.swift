import Darwin
import Foundation

/// Файли воркера в `<AppSupport>/MaControl`: кеш знімка охорони, непідтверджені події, pid.
/// `MACONTROL_WORKER_HOME` перевизначає теку (тести беруть тимчасову). Запис атомарний.
struct GuardStore {
    struct LegacyGuardCache: Decodable {
        let snapshot: LegacyGuardSnapshot?
        let focusByAwake: Bool?
    }

    let base: URL

    init(environment: [String: String] = ProcessInfo.processInfo.environment) {
        if let custom = environment["MACONTROL_WORKER_HOME"], !custom.isEmpty {
            base = URL(fileURLWithPath: custom, isDirectory: true)
        } else {
            base = FileManager.default.homeDirectoryForCurrentUser
                .appendingPathComponent("Library/Application Support/MaControl", isDirectory: true)
        }
    }

    var pluginsURL: URL { base.appendingPathComponent("plugins", isDirectory: true) }
    var socketURL: URL { pluginsURL.appendingPathComponent("guard.sock") }
    var guardPidURL: URL { pluginsURL.appendingPathComponent("guard.pid") }
    var lockURL: URL { pluginsURL.appendingPathComponent("guard.lock") }

    var guardURL: URL { base.appendingPathComponent("worker-guard.json") }
    var eventsURL: URL { base.appendingPathComponent("worker-events.json") }
    var pidURL: URL { base.appendingPathComponent("worker.pid") }
    /// Запит аварійної зупинки від `mc-worker stop` (Cli/StopRequest.swift): хто і коли.
    var stopURL: URL { base.appendingPathComponent("worker-stop.json") }
    private var stopLockURL: URL { base.appendingPathComponent("worker-stop.lock") }

    private var leasesURL: URL { pluginsURL.appendingPathComponent("guard-leases.json") }

    /// A missing file is a fresh start. A file that cannot be decoded is kept as `.bak` (and logged), never silently dropped:
    /// it may still describe changes that are applied on this Mac.
    func loadLeases() -> (cache: GuardLeaseCache, loss: String?) {
        guard let data = try? Data(contentsOf: leasesURL) else { return (GuardLeaseCache(), nil) }
        do {
            return (try JSONDecoder().decode(GuardLeaseCache.self, from: data), nil)
        } catch {
            let backup = leasesURL.appendingPathExtension("bak")
            try? FileManager.default.removeItem(at: backup)
            let kept = (try? FileManager.default.copyItem(at: leasesURL, to: backup)) != nil
            WorkerLog.write("mc-guard: cannot decode guard-leases.json (\(error.localizedDescription)); \(kept ? "kept as guard-leases.json.bak" : "backup failed"), starting empty")
            return (GuardLeaseCache(), "guard-leases.json could not be read, changes it held are unknown (\(kept ? "kept as .bak" : "no backup"))")
        }
    }

    @discardableResult
    func saveLeases(_ cache: GuardLeaseCache) -> Bool {
        do {
            try JSONEncoder().encode(cache).write(to: leasesURL, options: .atomic)
            return true
        } catch {
            WorkerLog.write("mc-guard: cannot persist leases: \(error.localizedDescription)")
            return false
        }
    }

    func loadLegacyGuard() -> LegacyGuardCache? { read(LegacyGuardCache.self, from: guardURL) }
    func loadStop() -> StopRequest? {
        guard let request = read(StopRequest.self, from: stopURL), let at = IsoDate.parse(request.at),
              Date().timeIntervalSince(at) <= 60 else { return nil }
        return request
    }

    func saveStop(_ request: StopRequest) -> Bool {
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        return withStopLock { try JSONEncoder().encode(request).write(to: stopURL, options: .atomic) }
    }

    func removeStop(ifOwnedBy request: StopRequest) {
        _ = withStopLock {
            guard read(StopRequest.self, from: stopURL) == request else { return }
            try FileManager.default.removeItem(at: stopURL)
        }
    }

    private func withStopLock(_ body: () throws -> Void) -> Bool {
        let fd = open(stopLockURL.path, O_CREAT | O_RDWR | O_CLOEXEC, 0o600)
        guard fd >= 0 else { return false }
        defer { close(fd) }
        while flock(fd, LOCK_EX) != 0 {
            guard errno == EINTR else { return false }
        }
        do {
            try body()
            return true
        } catch {
            return false
        }
    }

    func loadEvents() -> [GuardEvent] { read([GuardEvent].self, from: eventsURL) ?? [] }

    func readPid() -> pid_t? { readPid(at: pidURL) }

    func readGuardPid() -> pid_t? { readPid(at: guardPidURL) }

    func writeGuardPid() { writeData(Data("\(getpid())\n".utf8), to: guardPidURL) }

    private func readPid(at url: URL) -> pid_t? {
        guard let text = try? String(contentsOf: url, encoding: .utf8) else { return nil }
        return pid_t(text.trimmingCharacters(in: .whitespacesAndNewlines))
    }

    func writePid(_ pid: pid_t) { writeData(Data("\(pid)\n".utf8), to: pidURL) }

    /// Лише свій pid: новий воркер міг уже записати свій.
    func removePid(ifOwnedBy pid: pid_t) {
        guard readPid() == pid else { return }
        try? FileManager.default.removeItem(at: pidURL)
    }

    private func read<T: Decodable>(_ type: T.Type, from url: URL) -> T? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }

    private func writeData(_ data: Data, to url: URL) {
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        // .atomic: тимчасовий файл і rename, тож недописаного кешу не буде.
        try? data.write(to: url, options: .atomic)
    }
}
