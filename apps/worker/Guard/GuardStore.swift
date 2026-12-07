import Foundation

/// Файли воркера в `<AppSupport>/MaControl`: кеш знімка охорони, непідтверджені події, pid.
/// `MACONTROL_WORKER_HOME` перевизначає теку (тести беруть тимчасову). Запис атомарний.
struct GuardStore {
    /// Кеш знімка разом з ключами вже завершених частин: той самий знімок, що прийде ще раз, не спрацює вдруге.
    struct GuardCache: Codable {
        var snapshot: WorkerGuard?
        var handled: [String]
        /// Фокус «Сон» увімкнув Awake (закрита кришка): вимкнути його, коли кришку відкриють чи Awake скінчиться.
        var focusByAwake: Bool? = nil

        static let empty = GuardCache(snapshot: nil, handled: [])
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

    var guardURL: URL { base.appendingPathComponent("worker-guard.json") }
    var eventsURL: URL { base.appendingPathComponent("worker-events.json") }
    var pidURL: URL { base.appendingPathComponent("worker.pid") }
    /// Запит аварійної зупинки від `mc-worker stop` (Cli/StopRequest.swift): хто і коли. Воркер стирає його, коли зупинився.
    var stopURL: URL { base.appendingPathComponent("worker-stop.json") }

    func loadGuard() -> GuardCache { read(GuardCache.self, from: guardURL) ?? .empty }
    func loadStop() -> StopRequest? { read(StopRequest.self, from: stopURL) }
    func saveStop(_ request: StopRequest) { write(request, to: stopURL) }
    func removeStop() { try? FileManager.default.removeItem(at: stopURL) }
    func saveGuard(_ cache: GuardCache) { write(cache, to: guardURL) }
    func loadEvents() -> [GuardEvent] { read([GuardEvent].self, from: eventsURL) ?? [] }
    func saveEvents(_ events: [GuardEvent]) { write(events, to: eventsURL) }

    func readPid() -> pid_t? {
        guard let text = try? String(contentsOf: pidURL, encoding: .utf8) else { return nil }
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

    private func write<T: Encodable>(_ value: T, to url: URL) {
        guard let data = try? JSONEncoder().encode(value) else { return }
        writeData(data, to: url)
    }

    private func writeData(_ data: Data, to url: URL) {
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        // .atomic: тимчасовий файл і rename, тож недописаного кешу не буде.
        try? data.write(to: url, options: .atomic)
    }
}
