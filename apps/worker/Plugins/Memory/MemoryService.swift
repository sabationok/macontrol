import Darwin
import Foundation

/// Памʼять Mac для модуля «Памʼять» (контракт `MemoryReport`, рядок `memory`). Лише факти; що з цього тривога,
/// вирішує сервер. Цифри — як у Моніторі активності: «Використано» = програми + привʼязана + стиснена,
/// памʼять програми — сума `phys_footprint` її процесів.
final class MemoryService {
    /// Для скількох перших програм (за памʼяттю) звіт містить процеси групами; решта — лише підсумок.
    private let groupedCount = 20
    private var watched: [String: [ProcessGroups.Member]] = [:]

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
            [
                "title": app.owner.title,
                "bundlePath": app.owner.bundlePath as Any? ?? NSNull(),
                "path": appPath(app) as Any? ?? NSNull(),
                "bytes": app.bytes,
                "processes": app.members.count,
            ] as [String: Any]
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

    /// Програми за сумою памʼяті своїх процесів. Чужі процеси пропускаємо.
    private func scan() -> [AppUsage] {
        var byOwner: [ProcessCatalog.Owner: AppUsage] = [:]
        for pid in ProcessCatalog.pids() {
            guard let bytes = footprint(pid), bytes > 0, let path = ProcessCatalog.executablePath(pid), let owner = ProcessCatalog.owner(ofPath: path) else { continue }
            var usage = byOwner[owner] ?? AppUsage(owner: owner, bytes: 0, members: [])
            usage.bytes += bytes
            usage.members.append(ProcessGroups.Member(pid: pid, bytes: bytes, executable: path))
            byOwner[owner] = usage
        }
        return byOwner.values.sorted { $0.bytes > $1.bytes }
    }

    private func footprint(_ pid: pid_t) -> UInt64? {
        var info = rusage_info_v4()
        let result = withUnsafeMutablePointer(to: &info) {
            $0.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) { proc_pid_rusage(pid, RUSAGE_INFO_V4, $0) }
        }
        return result == 0 ? info.ri_phys_footprint : nil
    }
}
