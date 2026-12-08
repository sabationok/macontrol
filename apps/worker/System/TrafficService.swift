import Darwin
import Foundation

/// Трафік процесів для модуля «Трафік» (контракт `TrafficReport`, рядок `traffic`): накопичені байти кожного процесу
/// від його старту, як дає `nettop`. Дельти рахує сервер, тож пропущений звіт нічого не губить.
/// `nettop` збирає один замір близько пʼяти секунд: кличемо його не з main-черги.
enum TrafficService {
    static func report() -> [String: Any] {
        let result = Shell.run("/usr/bin/nettop", ["-P", "-x", "-L", "1", "-J", "bytes_in,bytes_out"])
        var processes: [[String: Any]] = []
        for line in result.lines.dropFirst() {
            guard let sample = parse(line) else { continue }
            // Назва для людини: програма, якій належить процес; інакше обрізане імʼя з nettop.
            let name = ProcessCatalog.owner(of: sample.pid)?.title ?? sample.name
            processes.append([
                "pid": Int(sample.pid), "name": name, "bytesIn": sample.bytesIn, "bytesOut": sample.bytesOut,
                // Коли процес стартував: сервер рахує новий pid з нуля, лише якщо той стартував після попереднього звіту.
                "startedAt": orNull(startedAt(sample.pid).map(IsoDate.string)),
            ])
        }
        return ["at": IsoDate.string(Date()), "processes": processes]
    }

    /// Час старту процесу; nil — процес чужий (root) або вже зник.
    private static func startedAt(_ pid: pid_t) -> Date? {
        var info = proc_bsdinfo()
        let size = Int32(MemoryLayout<proc_bsdinfo>.size)
        guard proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &info, size) == size else { return nil }
        return Date(timeIntervalSince1970: TimeInterval(info.pbi_start_tvsec) + TimeInterval(info.pbi_start_tvusec) / 1_000_000)
    }

    private struct Sample {
        let pid: pid_t
        let name: String
        let bytesIn: UInt64
        let bytesOut: UInt64
    }

    /// `Google Chrome H.1206,1958863,2629809,` → імʼя, pid після останньої крапки, байти.
    private static func parse(_ line: String) -> Sample? {
        let columns = line.split(separator: ",", omittingEmptySubsequences: false)
        guard columns.count >= 3, let dot = columns[0].lastIndex(of: ".") else { return nil }
        guard let pid = pid_t(columns[0][columns[0].index(after: dot)...]),
              let bytesIn = UInt64(columns[1]), let bytesOut = UInt64(columns[2]) else { return nil }
        guard bytesIn > 0 || bytesOut > 0 else { return nil }
        return Sample(pid: pid, name: String(columns[0][..<dot]), bytesIn: bytesIn, bytesOut: bytesOut)
    }
}
