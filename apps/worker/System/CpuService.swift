import Darwin
import Foundation

/// Процесор Mac для графіків (контракт `CpuReport`, рядок `cpu`): весь Mac, частини MaControl і найбільші програми.
/// Час процесора — накопичений лічильник, тому відсоток рахується між двома замірами: перший виклик лише запамʼятовує
/// базу й повертає nil. Викликати з однієї черги (`reportsQueue`): стан між замірами не захищений.
enum CpuService {
    /// Скільки програм у звіті.
    static let topCount = 10

    private struct Sample {
        let at: Date
        let uptimeNs: UInt64
        let ticks: (busy: UInt64, total: UInt64)?
        let processes: [pid_t: UInt64]
    }

    private static var previous: Sample?
    /// `ri_user_time` / `ri_system_time` на Apple Silicon — у тіках `mach_absolute_time`, не в наносекундах.
    private static let timebase: mach_timebase_info_data_t = {
        var info = mach_timebase_info_data_t()
        mach_timebase_info(&info)
        return info
    }()

    static func report() -> [String: Any]? {
        let now = Sample(at: Date(), uptimeNs: DispatchTime.now().uptimeNanoseconds, ticks: hostTicks(), processes: processTimes())
        defer { previous = now }
        guard let before = previous, now.uptimeNs > before.uptimeNs else { return nil }
        let elapsedNs = Double(now.uptimeNs - before.uptimeNs)

        // Відсоток одного ядра, як у Моніторі активності. Процес без попереднього заміру рахуємо, лише якщо він
        // стартував після нього: інакше його лічильник — увесь час від старту, а не за проміжок.
        var used: [pid_t: Double] = [:]
        for (pid, ns) in now.processes {
            let base: UInt64
            if let known = before.processes[pid] {
                base = known
            } else if let started = startTime(pid), started >= before.at {
                base = 0
            } else {
                continue
            }
            guard ns > base else { continue }
            used[pid] = Double(ns - base) / elapsedNs * 100
        }

        return [
            "total": round1(macPercent(before.ticks, now.ticks)),
            "cores": ProcessInfo.processInfo.activeProcessorCount,
            "macontrol": macontrol(used),
            "apps": topApps(used).map { ["title": $0.owner.title, "bundlePath": orNull($0.owner.bundlePath), "cpu": round1($0.cpu), "processes": $0.processes] },
        ]
    }

    // MARK: весь Mac

    /// `HOST_CPU_LOAD_INFO`: тіки всіх ядер разом; зайнято — user + system + nice.
    private static func hostTicks() -> (busy: UInt64, total: UInt64)? {
        var info = host_cpu_load_info()
        var count = mach_msg_type_number_t(MemoryLayout<host_cpu_load_info_data_t>.size / MemoryLayout<integer_t>.size)
        let result = withUnsafeMutablePointer(to: &info) {
            $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { host_statistics(mach_host_self(), HOST_CPU_LOAD_INFO, $0, &count) }
        }
        guard result == KERN_SUCCESS else { return nil }
        let user = UInt64(info.cpu_ticks.0), system = UInt64(info.cpu_ticks.1), idle = UInt64(info.cpu_ticks.2), nice = UInt64(info.cpu_ticks.3)
        return (user + system + nice, user + system + idle + nice)
    }

    /// Частка всіх ядер, 0–100.
    private static func macPercent(_ before: (busy: UInt64, total: UInt64)?, _ now: (busy: UInt64, total: UInt64)?) -> Double {
        guard let before, let now, now.total > before.total, now.busy >= before.busy else { return 0 }
        return Double(now.busy - before.busy) / Double(now.total - before.total) * 100
    }

    // MARK: процеси

    /// Час процесора кожного процесу, який воркер може прочитати (свої, не root), наносекунди.
    private static func processTimes() -> [pid_t: UInt64] {
        var times: [pid_t: UInt64] = [:]
        for pid in ProcessCatalog.pids() {
            var info = rusage_info_v2()
            let result = withUnsafeMutablePointer(to: &info) {
                $0.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) { proc_pid_rusage(pid, RUSAGE_INFO_V2, $0) }
            }
            guard result == 0 else { continue }
            times[pid] = (info.ri_user_time + info.ri_system_time) * UInt64(timebase.numer) / UInt64(timebase.denom)
        }
        return times
    }

    private static func bsdInfo(_ pid: pid_t) -> proc_bsdinfo? {
        var info = proc_bsdinfo()
        let size = Int32(MemoryLayout<proc_bsdinfo>.size)
        return proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &info, size) == size ? info : nil
    }

    private static func startTime(_ pid: pid_t) -> Date? {
        guard let info = bsdInfo(pid) else { return nil }
        return Date(timeIntervalSince1970: TimeInterval(info.pbi_start_tvsec) + TimeInterval(info.pbi_start_tvusec) / 1_000_000)
    }

    private static func parent(of pid: pid_t) -> pid_t? {
        guard let info = bsdInfo(pid) else { return nil }
        return pid_t(info.pbi_ppid)
    }

    // MARK: MaControl

    /// Воркер — цей процес і його трамплін (`Responsibility`); сервер — той, хто запустив трамплін; аппка — процеси
    /// бандла з id `….macontrol.app…`, крім сервера й воркера, що лежать у тому самому бандлі.
    private static func macontrol(_ used: [pid_t: Double]) -> [String: Any] {
        let worker = getpid()
        let trampoline = getppid()
        let server = trampoline > 1 ? parent(of: trampoline) : nil
        var own: Set<pid_t> = [worker]
        if trampoline > 1 { own.insert(trampoline) }
        if let server { own.insert(server) }
        var app = 0.0
        for (pid, cpu) in used where !own.contains(pid) {
            if ProcessCatalog.owner(of: pid)?.bundlePath.flatMap(ProcessCatalog.bundleIdentifier)?.hasPrefix(appBundlePrefix) == true { app += cpu }
        }
        let workerCpu = (used[worker] ?? 0) + (trampoline > 1 ? used[trampoline] ?? 0 : 0)
        return ["server": round1(server.flatMap { used[$0] } ?? 0), "worker": round1(workerCpu), "app": round1(app)]
    }

    /// Mac-аппка: `dev.vitalii.macontrol.app` і `.app.dev`.
    private static let appBundlePrefix = "dev.vitalii.macontrol.app"

    // MARK: програми

    private struct AppUsage {
        let owner: ProcessCatalog.Owner
        var cpu: Double
        var processes: Int
    }

    private static func topApps(_ used: [pid_t: Double]) -> [AppUsage] {
        var byOwner: [ProcessCatalog.Owner: AppUsage] = [:]
        for (pid, cpu) in used {
            guard let owner = ProcessCatalog.owner(of: pid) else { continue }
            var usage = byOwner[owner] ?? AppUsage(owner: owner, cpu: 0, processes: 0)
            usage.cpu += cpu
            usage.processes += 1
            byOwner[owner] = usage
        }
        return Array(byOwner.values.filter { $0.cpu >= 0.1 }.sorted { $0.cpu > $1.cpu }.prefix(topCount))
    }

    private static func round1(_ value: Double) -> Double { (value * 10).rounded() / 10 }
}
