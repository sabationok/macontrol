import Foundation

/// Власний журнал воркера: `~/Library/Logs/MaControl/worker.log`. stderr читає лише сервер, а сироту (сервер зник) і
/// команду з терміналу ніхто не слухає, тож усе важливе дублюється сюди. Рядок: час, pid, текст. Понад `limit` байтів
/// файл стає `worker.log.1` (одна стара копія). `MACONTROL_WORKER_LOG` перевизначає шлях (тести).
enum WorkerLog {
    static let limit = 1_000_000

    static let url: URL = {
        if let custom = ProcessInfo.processInfo.environment["MACONTROL_WORKER_LOG"], !custom.isEmpty {
            return URL(fileURLWithPath: custom)
        }
        return FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Logs/MaControl/worker.log")
    }()

    /// O_APPEND: воркер і команда з терміналу можуть писати водночас, рядки не перемішаються.
    static func write(_ text: String) {
        let path = url.path
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        if let size = (try? FileManager.default.attributesOfItem(atPath: path))?[.size] as? Int, size > limit {
            _ = rename(path, path + ".1")
        }
        let fd = open(path, O_WRONLY | O_APPEND | O_CREAT, 0o644)
        guard fd >= 0 else { return }
        defer { close(fd) }
        writeAll(fd, Data("\(IsoDate.string(Date())) [\(getpid())] \(text)\n".utf8))
    }
}

/// Рядок і в stderr (сервер пише його у свій журнал), і у власний журнал воркера.
func log(_ text: String) {
    logToStderr("mc-worker", text)
    WorkerLog.write(text)
}
