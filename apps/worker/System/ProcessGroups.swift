import Darwin
import Foundation

/// Як процеси однієї програми діляться на групи для сторінки програми (контракт `MemoryReportGroup`).
/// node, bun, deno — за проєктом: робоча папка процесу → корінь репозиторію (папка з `.git`, інакше з `package.json`).
/// Решта — за назвою виконуваного файлу («Google Chrome Helper (Renderer)»). Правил немає в налаштуваннях: це факти.
enum ProcessGroups {
    /// Скільки груп у звіті; решта йде в «Інші».
    static let topCount = 8
    static let othersTitle = "Інші"
    static let noProjectTitle = "Без проєкту"

    private static let projectRuntimes: Set<String> = ["node", "bun", "deno"]
    private static var roots: [String: String] = [:]
    private static let lock = NSLock()

    struct Member {
        let pid: pid_t
        let bytes: UInt64
        let executable: String
    }

    /// Групи за спаданням `bytes`, не більше `topCount` (+ «Інші»). Кожна — з найбільшим своїм процесом.
    static func groups(_ members: [Member]) -> [[String: Any]] {
        struct Group { var bytes: UInt64 = 0; var processes = 0; var largest: (title: String, bytes: UInt64)? }
        var byTitle: [String: Group] = [:]
        for member in members {
            let name = (member.executable as NSString).lastPathComponent
            let title = projectRuntimes.contains(name) ? project(of: member.pid) : name
            var group = byTitle[title] ?? Group()
            group.bytes += member.bytes
            group.processes += 1
            if member.bytes > (group.largest?.bytes ?? 0) {
                group.largest = (projectRuntimes.contains(name) ? script(of: member.pid) ?? name : name, member.bytes)
            }
            byTitle[title] = group
        }
        let sorted = byTitle.sorted { $0.value.bytes > $1.value.bytes }
        var rows = sorted.prefix(topCount).map { row($0.key, $0.value.bytes, $0.value.processes, $0.value.largest) }
        let rest = sorted.dropFirst(topCount)
        if !rest.isEmpty {
            let biggest = rest.compactMap(\.value.largest).max { $0.bytes < $1.bytes }
            rows.append(row(othersTitle, rest.reduce(0) { $0 + $1.value.bytes }, rest.reduce(0) { $0 + $1.value.processes }, biggest))
        }
        return rows
    }

    private static func row(_ title: String, _ bytes: UInt64, _ processes: Int, _ largest: (title: String, bytes: UInt64)?) -> [String: Any] {
        var row: [String: Any] = ["title": title, "bytes": bytes, "processes": processes]
        if let largest { row["largest"] = ["title": largest.title, "bytes": largest.bytes] }
        return row
    }

    /// Назва проєкту за робочою папкою процесу; без папки або з папкою поза проєктами — «Без проєкту».
    private static func project(of pid: pid_t) -> String {
        guard let cwd = workingDirectory(pid) else { return noProjectTitle }
        lock.lock()
        defer { lock.unlock() }
        if let cached = roots[cwd] { return cached }
        let title = projectRoot(cwd).map(projectTitle) ?? noProjectTitle
        roots[cwd] = title
        return title
    }

    /// Найближча вгору папка з `.git`, інакше найвища з `package.json`; домашня папка і корінь диска — не проєкт.
    private static func projectRoot(_ cwd: String) -> String? {
        let home = NSHomeDirectory()
        let files = FileManager.default
        var dir = cwd
        var withPackage: String?
        while dir != "/" && dir != home && dir.hasPrefix("/") {
            if files.fileExists(atPath: dir + "/.git") { return dir }
            if files.fileExists(atPath: dir + "/package.json") { withPackage = dir }
            dir = (dir as NSString).deletingLastPathComponent
        }
        return withPackage
    }

    /// Назва проєкту для людини. Worktree (`<repo>/.claude/worktrees/<name>`) — назва репозиторію. Папка без `.git`
    /// (розгорнута версія, напр. `runner-api/0.1.0`) — `name` з її package.json без scope, інакше папка вище,
    /// якщо сама папка названа як версія.
    private static func projectTitle(_ root: String) -> String {
        if let range = root.range(of: "/.claude/worktrees/") {
            return (String(root[..<range.lowerBound]) as NSString).lastPathComponent
        }
        let folder = (root as NSString).lastPathComponent
        if FileManager.default.fileExists(atPath: root + "/.git") { return folder }
        if let data = FileManager.default.contents(atPath: root + "/package.json"),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let name = json["name"] as? String, !name.isEmpty {
            return name.split(separator: "/").last.map(String.init) ?? name
        }
        if folder.range(of: #"^v?\d+(\.\d+)+"#, options: .regularExpression) != nil {
            return ((root as NSString).deletingLastPathComponent as NSString).lastPathComponent
        }
        return folder
    }

    private static func workingDirectory(_ pid: pid_t) -> String? {
        var info = proc_vnodepathinfo()
        let size = Int32(MemoryLayout<proc_vnodepathinfo>.size)
        guard proc_pidinfo(pid, PROC_PIDVNODEPATHINFO, 0, &info, size) == size else { return nil }
        let path = withUnsafeBytes(of: info.pvi_cdir.vip_path) { raw in String(cString: raw.bindMemory(to: CChar.self).baseAddress!) }
        return path.isEmpty ? nil : path
    }

    /// Перший аргумент-файл процесу (`node …/next/dist/bin/next dev` → «next»), щоб група показала, що саме бігає.
    private static func script(of pid: pid_t) -> String? {
        var mib: [Int32] = [CTL_KERN, KERN_PROCARGS2, pid]
        var size = 0
        guard sysctl(&mib, 3, nil, &size, nil, 0) == 0, size > MemoryLayout<Int32>.size else { return nil }
        var buffer = [UInt8](repeating: 0, count: size)
        guard sysctl(&mib, 3, &buffer, &size, nil, 0) == 0 else { return nil }
        let argc = buffer.withUnsafeBytes { $0.load(as: Int32.self) }
        // Після argc: шлях до файлу, нулі-вирівнювання, далі argv рядками через \0.
        var index = MemoryLayout<Int32>.size
        while index < size && buffer[index] != 0 { index += 1 }
        while index < size && buffer[index] == 0 { index += 1 }
        var args: [String] = []
        while index < size && args.count < Int(argc) {
            let start = index
            while index < size && buffer[index] != 0 { index += 1 }
            args.append(String(decoding: buffer[start..<index], as: UTF8.self))
            index += 1
        }
        guard let file = args.dropFirst().first(where: { !$0.hasPrefix("-") }) else { return nil }
        let name = (file as NSString).lastPathComponent
        let stem = (name as NSString).deletingPathExtension
        // `…/bin/next` → «next»; `index.js` / `main.js` нічого не кажуть — тоді назва папки над ними.
        if ["index", "main", "cli", "server"].contains(stem) {
            let parent = ((file as NSString).deletingLastPathComponent as NSString).lastPathComponent
            return parent.isEmpty || parent == "dist" || parent == "bin" || parent == "/" ? stem : parent
        }
        return stem.isEmpty ? nil : stem
    }
}
