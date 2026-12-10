import Darwin
import Foundation

/// Процеси Mac і програми, яким вони належать: спільне для звітів памʼяті й трафіку.
/// Програма — зовнішній `.app` зі шляху виконуваного файлу (`/Applications/Google Chrome.app/…/Helper` → Chrome),
/// назва — `CFBundleName` (кеш за шляхом бандла). Процес поза `.app` — окремий рядок з імʼям процесу.
enum ProcessCatalog {
    struct Owner: Hashable {
        let title: String
        /// Шлях до зовнішнього `.app`; nil — процес поза програмою.
        let bundlePath: String?
    }

    private static var titles: [String: String] = [:]
    private static var identifiers: [String: String] = [:]
    private static let lock = NSLock()

    /// Усі pid, які бачить воркер (без 0).
    static func pids() -> [pid_t] {
        let count = proc_listallpids(nil, 0)
        guard count > 0 else { return [] }
        var buffer = [pid_t](repeating: 0, count: Int(count) + 32)
        let filled = buffer.withUnsafeMutableBytes { proc_listallpids($0.baseAddress, Int32($0.count)) }
        guard filled > 0 else { return [] }
        return buffer.prefix(Int(filled)).filter { $0 > 0 }
    }

    /// Чий процес; nil — процес уже зник або чужий (немає шляху).
    static func owner(of pid: pid_t) -> Owner? {
        executablePath(pid).flatMap(owner(ofPath:))
    }

    /// Чий процес за шляхом його виконуваного файлу.
    static func owner(ofPath path: String) -> Owner? {
        if let bundlePath = outerBundle(path) {
            return Owner(title: title(ofBundle: bundlePath), bundlePath: bundlePath)
        }
        return Owner(title: (path as NSString).lastPathComponent, bundlePath: nil)
    }

    static func executablePath(_ pid: pid_t) -> String? {
        var buffer = [CChar](repeating: 0, count: 4 * Int(MAXPATHLEN))
        let length = proc_pidpath(pid, &buffer, UInt32(buffer.count))
        guard length > 0 else { return nil }
        return String(cString: buffer)
    }

    /// Перший `.app` у шляху: програма разом з усіма своїми помічниками.
    private static func outerBundle(_ path: String) -> String? {
        guard let range = path.range(of: ".app/") else { return nil }
        return String(path[..<range.lowerBound]) + ".app"
    }

    /// `CFBundleIdentifier` бандла (кеш за шляхом); nil — без id.
    static func bundleIdentifier(_ bundlePath: String) -> String? {
        lock.lock()
        defer { lock.unlock() }
        if let cached = identifiers[bundlePath] { return cached.isEmpty ? nil : cached }
        let identifier = Bundle(path: bundlePath)?.bundleIdentifier ?? ""
        identifiers[bundlePath] = identifier
        return identifier.isEmpty ? nil : identifier
    }

    private static func title(ofBundle bundlePath: String) -> String {
        lock.lock()
        defer { lock.unlock() }
        if let cached = titles[bundlePath] { return cached }
        let info = Bundle(path: bundlePath)?.infoDictionary
        let name = (info?["CFBundleDisplayName"] as? String) ?? (info?["CFBundleName"] as? String)
        let title = (name?.isEmpty == false ? name : nil) ?? ((bundlePath as NSString).lastPathComponent as NSString).deletingPathExtension
        titles[bundlePath] = title
        return title
    }
}
