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
        /// % одного ядра від попереднього повного скану; nil — pid бачимо вперше.
        var cpu: Double? = nil
    }

    /// Скільки процесів групи йде у звіт (найбільші); решта лише в сумах.
    static let membersCount = 40
    static let mcpTitle = "MCP-сервери"

    /// Групи за спаданням `bytes`, не більше `topCount` (+ «Інші»). Кожна — з найбільшим своїм процесом і складом.
    static func groups(_ members: [Member]) -> [[String: Any]] {
        struct Group { var bytes: UInt64 = 0; var processes: [Process] = [] }
        var byTitle: [String: Group] = [:]
        for member in members {
            let name = (member.executable as NSString).lastPathComponent
            let runtime = projectRuntimes.contains(name)
            let args = arguments(of: member.pid)
            let cwd = runtime ? workingDirectory(member.pid) : nil
            // Процеси, які Claude Code запускає напряму, — це stdio MCP-сервери сесій, а не проєкт, з якого їх запущено.
            let title = runtime ? (parentName(member.pid) == "claude" ? mcpTitle : project(ofDirectory: cwd)) : name
            let process = Process(
                name: runtime ? script(args) ?? name : name,
                args: shortArgs(runtime ? Array(args.dropFirst(2)) : Array(args.dropFirst())),
                folder: cwd.flatMap(relativeFolder),
                bytes: member.bytes,
                cpu: member.cpu,
                startedAt: startTime(member.pid)
            )
            var group = byTitle[title] ?? Group()
            group.bytes += member.bytes
            group.processes.append(process)
            byTitle[title] = group
        }
        let sorted = byTitle.sorted { $0.value.bytes > $1.value.bytes }
        var rows = sorted.prefix(topCount).map { row($0.key, $0.value.bytes, $0.value.processes) }
        let rest = sorted.dropFirst(topCount)
        if !rest.isEmpty {
            rows.append(row(othersTitle, rest.reduce(0) { $0 + $1.value.bytes }, rest.flatMap(\.value.processes)))
        }
        return rows
    }

    /// Один процес групи для сторінки групи (контракт `MemoryReportProcess`).
    private struct Process {
        let name: String
        let args: String
        let folder: String?
        let bytes: UInt64
        let cpu: Double?
        let startedAt: Int?
    }

    private static func row(_ title: String, _ bytes: UInt64, _ processes: [Process]) -> [String: Any] {
        let sorted = processes.sorted { $0.bytes > $1.bytes }
        var row: [String: Any] = ["title": title, "bytes": bytes, "processes": processes.count]
        let cpus = processes.compactMap(\.cpu)
        if !cpus.isEmpty { row["cpu"] = round1(cpus.reduce(0, +)) }
        if let largest = sorted.first { row["largest"] = ["title": largest.name, "bytes": largest.bytes] }
        row["members"] = sorted.prefix(membersCount).map { process -> [String: Any] in
            var item: [String: Any] = ["name": process.name, "args": process.args, "bytes": process.bytes]
            if let cpu = process.cpu { item["cpu"] = round1(cpu) }
            if let folder = process.folder { item["folder"] = folder }
            if let startedAt = process.startedAt { item["startedAt"] = startedAt }
            return item
        }
        return row
    }

    private static func round1(_ value: Double) -> Double { (value * 10).rounded() / 10 }

    /// Аргументи для людини: шляхи — лише назва файлу, без `ключ=значення` і довгих рядків, схожих на токени. Не більше пʼяти.
    private static func shortArgs(_ args: [String]) -> String {
        args.compactMap { arg -> String? in
            if arg.contains("=") || arg.count > 40 { return nil }
            if arg.range(of: #"^[A-Za-z0-9_\-]{24,}$"#, options: .regularExpression) != nil { return nil }
            return arg.hasPrefix("/") ? (arg as NSString).lastPathComponent : arg
        }
        .prefix(5)
        .joined(separator: " ")
    }

    /// Папка процесу відносно кореня його проєкту (`apps/api`); корінь — «.»; поза проєктом — nil.
    private static func relativeFolder(_ cwd: String) -> String? {
        guard let root = projectRoot(cwd) else { return nil }
        if cwd == root { return "." }
        return cwd.hasPrefix(root + "/") ? String(cwd.dropFirst(root.count + 1)) : nil
    }

    /// Unix-час старту процесу, секунди.
    private static func startTime(_ pid: pid_t) -> Int? {
        var info = proc_bsdinfo()
        let size = Int32(MemoryLayout<proc_bsdinfo>.size)
        guard proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &info, size) == size else { return nil }
        return Int(info.pbi_start_tvsec)
    }

    /// Назва виконуваного файлу батьківського процесу.
    private static func parentName(_ pid: pid_t) -> String? {
        var info = proc_bsdinfo()
        let size = Int32(MemoryLayout<proc_bsdinfo>.size)
        guard proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &info, size) == size else { return nil }
        var buffer = [CChar](repeating: 0, count: Int(MAXPATHLEN))
        guard proc_pidpath(pid_t(info.pbi_ppid), &buffer, UInt32(buffer.count)) > 0 else { return nil }
        return (String(cString: buffer) as NSString).lastPathComponent
    }

    /// Назва проєкту за робочою папкою процесу; без папки або з папкою поза проєктами — «Без проєкту».
    private static func project(ofDirectory cwd: String?) -> String {
        guard let cwd else { return noProjectTitle }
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

    /// argv процесу; порожньо, якщо macOS не дає (чужий процес).
    private static func arguments(of pid: pid_t) -> [String] {
        var mib: [Int32] = [CTL_KERN, KERN_PROCARGS2, pid]
        var size = 0
        guard sysctl(&mib, 3, nil, &size, nil, 0) == 0, size > MemoryLayout<Int32>.size else { return [] }
        var buffer = [UInt8](repeating: 0, count: size)
        guard sysctl(&mib, 3, &buffer, &size, nil, 0) == 0 else { return [] }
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
        return args
    }

    /// Перший аргумент-файл процесу (`node …/next/dist/bin/next dev` → «next»), щоб було видно, що саме бігає.
    private static func script(_ args: [String]) -> String? {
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
