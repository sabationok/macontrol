import Darwin
import Foundation

/// Хто попросив аварійну зупинку: процес команди, її батьківський процес (оболонка, скрипт), користувач і термінал.
/// Іде в журнал воркера; сервер бачить лише причину `emergencyStop`.
struct StopRequest: Codable, Equatable {
    let at: String
    let pid: Int32
    let parentPid: Int32
    let parent: String
    let user: String
    let tty: String?

    /// Запит від цього процесу (команди з терміналу).
    static func current() -> StopRequest {
        let parentPid = getppid()
        return StopRequest(
            at: IsoDate.string(Date()), pid: getpid(), parentPid: parentPid, parent: processName(parentPid) ?? "?",
            user: NSUserName(), tty: ttyname(0).map { String(cString: $0) }
        )
    }

    var text: String {
        "pid \(pid), parent \(parent) (\(parentPid)), user \(user)" + (tty.map { ", tty \($0)" } ?? "")
    }

    private static func processName(_ pid: pid_t) -> String? {
        var buffer = [CChar](repeating: 0, count: 4 * Int(MAXPATHLEN))
        guard proc_pidpath(pid, &buffer, UInt32(buffer.count)) > 0 else { return nil }
        return URL(fileURLWithPath: String(cString: buffer)).lastPathComponent
    }
}
