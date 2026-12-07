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
    writeAll(2, Data("mc-worker: \(text)\n".utf8))
    WorkerLog.write(text)
}

func writeAll(_ fd: Int32, _ data: Data) {
    data.withUnsafeBytes { raw in
        guard var pointer = raw.baseAddress else { return }
        var left = raw.count
        while left > 0 {
            let written = Darwin.write(fd, pointer, left)
            if written < 0 && errno == EINTR { continue }
            guard written > 0 else { return }
            pointer += written
            left -= written
        }
    }
}
