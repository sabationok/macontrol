import Darwin
import Foundation

/// Памʼять Mac для модуля «Памʼять» (контракт `MemoryReport`, рядок `memory`). Лише факти; що з цього тривога,
/// вирішує сервер. Цифри — як у Моніторі активності: «Використано» = програми + привʼязана + стиснена,
/// памʼять програми — сума `phys_footprint` її процесів.
enum MemoryService {
    /// Скільки програм у звіті.
    static let topCount = 10

    static func report() -> [String: Any] {
        let pageSize = UInt64(vm_kernel_page_size)
        let vm = vmStatistics()
        let appPages = UInt64(vm?.internal_page_count ?? 0) &- UInt64(vm?.purgeable_count ?? 0)
        let wired = UInt64(vm?.wire_count ?? 0)
        let compressed = UInt64(vm?.compressor_page_count ?? 0)
        let swap = swapUsage()
        return [
            "pressure": pressure(),
            "totalBytes": sysctlUInt64("hw.memsize") ?? 0,
            "usedBytes": (appPages + wired + compressed) * pageSize,
            "compressedBytes": compressed * pageSize,
            "swapUsedBytes": swap.used,
            "swapTotalBytes": swap.total,
            "apps": topApps().map { ["title": $0.owner.title, "bundlePath": orNull($0.owner.bundlePath), "bytes": $0.bytes, "processes": $0.members.count, "groups": ProcessGroups.groups($0.members)] },
        ]
    }

    /// `kern.memorystatus_vm_pressure_level`: 1 норма, 2 попередження, 4 критично.
    private static func pressure() -> String {
        switch sysctlUInt64("kern.memorystatus_vm_pressure_level") {
        case 4: return "critical"
        case 2: return "warning"
        default: return "normal"
        }
    }

    private static func vmStatistics() -> vm_statistics64? {
        var stats = vm_statistics64()
        var count = mach_msg_type_number_t(MemoryLayout<vm_statistics64_data_t>.size / MemoryLayout<integer_t>.size)
        let result = withUnsafeMutablePointer(to: &stats) {
            $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { host_statistics64(mach_host_self(), HOST_VM_INFO64, $0, &count) }
        }
        return result == KERN_SUCCESS ? stats : nil
    }

    private static func swapUsage() -> (used: UInt64, total: UInt64) {
        var usage = xsw_usage()
        var size = MemoryLayout<xsw_usage>.size
        guard sysctlbyname("vm.swapusage", &usage, &size, nil, 0) == 0 else { return (0, 0) }
        return (usage.xsu_used, usage.xsu_total)
    }

    private static func sysctlUInt64(_ name: String) -> UInt64? {
        var value: UInt64 = 0
        var size = MemoryLayout<UInt64>.size
        guard sysctlbyname(name, &value, &size, nil, 0) == 0 else { return nil }
        // Деякі ключі 32-бітні: тоді заповнено лише молодші 4 байти.
        return size == MemoryLayout<UInt32>.size ? UInt64(UInt32(truncatingIfNeeded: value)) : value
    }

    private struct AppUsage {
        let owner: ProcessCatalog.Owner
        var bytes: UInt64
        var members: [ProcessGroups.Member]
    }

    /// Програми за сумою памʼяті своїх процесів. Процеси інших користувачів (root) воркер не читає: їх пропускаємо.
    private static func topApps() -> [AppUsage] {
        var byOwner: [ProcessCatalog.Owner: AppUsage] = [:]
        for pid in ProcessCatalog.pids() {
            guard let bytes = footprint(pid), bytes > 0, let path = ProcessCatalog.executablePath(pid), let owner = ProcessCatalog.owner(ofPath: path) else { continue }
            var usage = byOwner[owner] ?? AppUsage(owner: owner, bytes: 0, members: [])
            usage.bytes += bytes
            usage.members.append(ProcessGroups.Member(pid: pid, bytes: bytes, executable: path))
            byOwner[owner] = usage
        }
        return Array(byOwner.values.sorted { $0.bytes > $1.bytes }.prefix(topCount))
    }

    private static func footprint(_ pid: pid_t) -> UInt64? {
        var info = rusage_info_v4()
        let result = withUnsafeMutablePointer(to: &info) {
            $0.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) { proc_pid_rusage(pid, RUSAGE_INFO_V4, $0) }
        }
        return result == 0 ? info.ri_phys_footprint : nil
    }
}
