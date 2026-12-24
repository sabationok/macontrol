import Darwin
import Foundation

/// Памʼять Mac для модуля «Памʼять» (контракт `MemoryReport`, рядок `memory`). Лише факти; що з цього тривога,
/// вирішує сервер. Цифри — як у Моніторі активності: «Використано» = програми + привʼязана + стиснена,
/// памʼять програми — сума `phys_footprint` її процесів.
final class MemoryService {
    /// Для скількох перших програм (за памʼяттю) звіт містить процеси групами; решта — лише підсумок.
    private let groupedCount = 20
    private var watched: [String: [ProcessGroups.Member]] = [:]
    /// Час процесора (нс) і момент заміру (uptime, нс) кожного pid з попереднього повного скану: з нього рахуємо `cpu`.
    private var previousCpu: [pid_t: (ns: UInt64, at: UInt64)] = [:]
    /// `ri_user_time` / `ri_system_time` — у тіках `mach_absolute_time`, не в наносекундах.
    private static let timebase: mach_timebase_info_data_t = {
        var info = mach_timebase_info_data_t()
        mach_timebase_info(&info)
        return info
    }()

    func totals() -> [String: Any] {
        let pageSize = UInt64(vm_kernel_page_size)
        var values: [String: Any] = ["pageSizeBytes": pageSize]
        var unavailable: [String] = []
        func record(_ key: String, _ value: Any?) {
            if let value { values[key] = value }
            else { unavailable.append(key) }
        }

        record("pressure", pressure())
        record("totalBytes", sysctlUInt64("hw.memsize"))
        let available = sysctlUInt64("kern.memorystatus_level")
        record("availablePercent", available.flatMap { $0 <= 100 ? $0 : nil })
        if let vm = vmStatistics() {
            let internalPages = UInt64(vm.internal_page_count)
            let appPages = internalPages - min(internalPages, UInt64(vm.purgeable_count))
            let wired = UInt64(vm.wire_count)
            let compressed = UInt64(vm.compressor_page_count)
            values["usedBytes"] = (appPages + wired + compressed) * pageSize
            values["compressedBytes"] = compressed * pageSize
            values["wiredBytes"] = wired * pageSize
            values["cachedBytes"] = UInt64(vm.external_page_count) * pageSize
            values["freeBytes"] = UInt64(vm.free_count) * pageSize
            values["pageouts"] = vm.pageouts
            values["swapouts"] = vm.swapouts
        } else {
            unavailable += ["usedBytes", "compressedBytes", "wiredBytes", "cachedBytes", "freeBytes", "pageouts", "swapouts"]
        }
        let swap = swapUsage()
        record("swapUsedBytes", swap?.used)
        record("swapTotalBytes", swap?.total)
        if !unavailable.isEmpty { values["unavailable"] = unavailable }
        return values
    }

    /// `kern.memorystatus_vm_pressure_level`: 1 норма, 2 попередження, 4 критично.
    private func pressure() -> String? {
        switch sysctlUInt64("kern.memorystatus_vm_pressure_level") {
        case 4: return "critical"
        case 2: return "warning"
        case 1: return "normal"
        default: return nil
        }
    }

    private func vmStatistics() -> vm_statistics64? {
        var stats = vm_statistics64()
        var count = mach_msg_type_number_t(MemoryLayout<vm_statistics64_data_t>.size / MemoryLayout<integer_t>.size)
        let result = withUnsafeMutablePointer(to: &stats) {
            $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { host_statistics64(mach_host_self(), HOST_VM_INFO64, $0, &count) }
        }
        return result == KERN_SUCCESS && Int(count) >= MemoryLayout<vm_statistics64_data_t>.size / MemoryLayout<integer_t>.size ? stats : nil
    }

    private func swapUsage() -> (used: UInt64, total: UInt64)? {
        var usage = xsw_usage()
        var size = MemoryLayout<xsw_usage>.size
        guard sysctlbyname("vm.swapusage", &usage, &size, nil, 0) == 0, size == MemoryLayout<xsw_usage>.size else { return nil }
        return (usage.xsu_used, usage.xsu_total)
    }

    private func sysctlUInt64(_ name: String) -> UInt64? {
        var value: UInt64 = 0
        var size = MemoryLayout<UInt64>.size
        guard sysctlbyname(name, &value, &size, nil, 0) == 0, size == 4 || size == 8 else { return nil }
        // Деякі ключі 32-бітні: тоді заповнено лише молодші 4 байти.
        return size == MemoryLayout<UInt32>.size ? UInt64(UInt32(truncatingIfNeeded: value)) : value
    }

    private struct AppUsage {
        let owner: ProcessCatalog.Owner
        var bytes: UInt64
        var cpu: Double?
        var members: [ProcessGroups.Member]
    }

    func full(watch: [String], spike: String?) -> [String: Any] {
        let apps = scan()
        watched = Dictionary(uniqueKeysWithValues: watch.map { key in
            let members = apps.filter { app in
                if app.owner.title == key || app.owner.bundlePath == key { return true }
                return app.owner.bundlePath.flatMap(ProcessCatalog.bundleIdentifier) == key
            }.flatMap(\.members)
            return (key, members)
        })
        let summaries = apps.map { app in
            var summary: [String: Any] = [
                "title": app.owner.title,
                "bundlePath": app.owner.bundlePath as Any? ?? NSNull(),
                "path": appPath(app) as Any? ?? NSNull(),
                "bytes": app.bytes,
                "processes": app.members.count,
            ]
            if let cpu = app.cpu { summary["cpu"] = cpu }
            return summary
        }
        let rows = zip(apps, summaries).enumerated().map { index, pair in
            var row = pair.1
            if index < groupedCount { row["groups"] = ProcessGroups.groups(pair.0.members) }
            return row
        }
        var report: [String: Any] = ["apps": rows]
        if let spike { report["spike"] = ["id": spike, "apps": Array(summaries.prefix(5))] }
        return report
    }

    /// Шлях програми: `.app`, а без нього — виконуваний файл її найбільшого процесу.
    private func appPath(_ app: AppUsage) -> String? {
        app.owner.bundlePath ?? app.members.max { $0.bytes < $1.bytes }?.executable
    }

    /// The full scan discovers PIDs. Fast samples only revisit the watched PIDs.
    func watchedBytes(_ watch: [String]) -> [String: UInt64] {
        watched.filter { watch.contains($0.key) }.mapValues { members in
            members.reduce(0) { total, member in
                guard ProcessCatalog.executablePath(member.pid) == member.executable else { return total }
                return total + (footprint(member.pid) ?? 0)
            }
        }
    }

    /// Програми за сумою памʼяті своїх процесів. Чужі процеси пропускаємо. Той самий виклик rusage дає і час
    /// процесора: `cpu` — % одного ядра від попереднього повного скану (може бути більше 100); перший скан pid його не має.
    private func scan() -> [AppUsage] {
        let now = DispatchTime.now().uptimeNanoseconds
        var seen: [pid_t: (ns: UInt64, at: UInt64)] = [:]
        var byOwner: [ProcessCatalog.Owner: AppUsage] = [:]
        for pid in ProcessCatalog.pids() {
            guard let usage = rusage(pid), usage.bytes > 0, let path = ProcessCatalog.executablePath(pid), let owner = ProcessCatalog.owner(ofPath: path) else { continue }
            seen[pid] = (usage.cpuNs, now)
            var cpu: Double?
            if let before = previousCpu[pid], now > before.at, usage.cpuNs >= before.ns {
                cpu = Double(usage.cpuNs - before.ns) / Double(now - before.at) * 100
            }
            var app = byOwner[owner] ?? AppUsage(owner: owner, bytes: 0, cpu: nil, members: [])
            app.bytes += usage.bytes
            if let cpu { app.cpu = (app.cpu ?? 0) + cpu }
            app.members.append(ProcessGroups.Member(pid: pid, bytes: usage.bytes, executable: path, cpu: cpu))
            byOwner[owner] = app
        }
        previousCpu = seen
        return byOwner.values.map { app in
            var app = app
            app.cpu = app.cpu.map(Self.round1)
            return app
        }.sorted { $0.bytes > $1.bytes }
    }

    static func round1(_ value: Double) -> Double { (value * 10).rounded() / 10 }

    private func rusage(_ pid: pid_t) -> (bytes: UInt64, cpuNs: UInt64)? {
        var info = rusage_info_v4()
        let result = withUnsafeMutablePointer(to: &info) {
            $0.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) { proc_pid_rusage(pid, RUSAGE_INFO_V4, $0) }
        }
        guard result == 0 else { return nil }
        let ticks = info.ri_user_time &+ info.ri_system_time
        let tb = Self.timebase
        let denom = UInt64(max(tb.denom, 1)), numer = UInt64(tb.numer)
        return (info.ri_phys_footprint, (ticks / denom) * numer + (ticks % denom) * numer / denom)
    }

    private func footprint(_ pid: pid_t) -> UInt64? { rusage(pid)?.bytes }
}
