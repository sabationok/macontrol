import Darwin
import Foundation

/// Один воркер на Mac. Новий читає `worker.pid`: якщо там живий наш `mc-worker` (напр. сирота після перезапуску
/// сервера), шле йому SIGTERM, чекає, поки той вийде, і бере кеш знімка. Нікого іншого не чіпає.
enum WorkerHandover {
    static let executableName = "mc-worker"
    /// Скільки чекаємо, поки старий воркер вийде (він виходить одразу, сон не чіпає).
    static let waitLimit: TimeInterval = 3

    static func takeOver(_ store: GuardStore) {
        if let pid = store.readPid(), isOurWorker(pid) {
            kill(pid, SIGTERM)
            let deadline = Date().addingTimeInterval(waitLimit)
            while kill(pid, 0) == 0 && Date() < deadline { usleep(50_000) }
        }
        store.writePid(getpid())
    }

    /// Живий процес з нашим бінарником, і це не ми й не наш трамплін (Responsibility).
    static func isOurWorker(_ pid: pid_t) -> Bool {
        isOurProcess(pid, named: executableName)
    }

    static func isOurProcess(_ pid: pid_t, named name: String) -> Bool {
        guard pid > 1, pid != getpid(), pid != getppid(), kill(pid, 0) == 0 else { return false }
        var buffer = [CChar](repeating: 0, count: 4 * Int(MAXPATHLEN))
        guard proc_pidpath(pid, &buffer, UInt32(buffer.count)) > 0 else { return false }
        return URL(fileURLWithPath: String(cString: buffer)).lastPathComponent == name
    }
}
