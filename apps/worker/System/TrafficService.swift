import Darwin
import Foundation

/// Трафік процесів для модуля «Трафік» (контракт `TrafficReport`, рядок `traffic`): накопичені байти кожного процесу
/// від його старту й лічильники окремих сокетів із зонами. Дельти рахує сервер.
/// `nettop` збирає один замір близько пʼяти секунд: кличемо його не з main-черги.
enum TrafficService {
    static func report() -> [String: Any] {
        let result = Shell.run("/usr/bin/nettop", ["-L", "1", "-x", "-n", "-J", "bytes_in,bytes_out"])
        let processes = parseProcesses(result.lines.dropFirst())
        return ["at": IsoDate.string(Date()), "processes": processes]
    }

    private static func parseProcesses(_ lines: ArraySlice<String>) -> [[String: Any]] {
        var processes: [[String: Any]] = []
        var currentProcess: [String: Any]?
        var sockets: [[String: Any]] = []
        func finishProcess() {
            if var process = currentProcess {
                process["sockets"] = sockets
                processes.append(process)
            }
            currentProcess = nil
            sockets.removeAll()
        }

        for line in lines {
            let columns = line.split(separator: ",", omittingEmptySubsequences: false)
            let key = columns[0].trimmingCharacters(in: .whitespaces)
            if let separator = key.range(of: "<->"), let protocolEnd = key.firstIndex(of: " "), protocolEnd < separator.lowerBound {
                guard currentProcess != nil, let bytes = counters(columns) else { continue }
                let local = key[key.index(after: protocolEnd)..<separator.lowerBound]
                let remote = key[separator.upperBound...]
                let zone = TrafficZoneClassifier.classify(local: local, remote: remote)
                sockets.append(["key": key, "zone": zone.rawValue, "bytesIn": bytes.inbound, "bytesOut": bytes.outbound])
                continue
            }

            finishProcess()
            guard let sample = parseProcess(key, columns: columns) else { continue }
            // Назва для людини: програма, якій належить процес; інакше обрізане імʼя з nettop.
            let name = ProcessCatalog.owner(of: sample.pid)?.title ?? sample.name
            currentProcess = [
                "pid": Int(sample.pid), "name": name, "bytesIn": sample.bytesIn, "bytesOut": sample.bytesOut,
                // Коли процес стартував: сервер рахує новий pid з нуля, лише якщо той стартував після попереднього звіту.
                "startedAt": orNull(startedAt(sample.pid).map(IsoDate.string)),
            ]
        }
        finishProcess()
        return processes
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
    private static func parseProcess(_ key: String, columns: [Substring]) -> Sample? {
        guard let dot = key.lastIndex(of: "."), let pid = pid_t(key[key.index(after: dot)...]),
              let bytes = counters(columns), bytes.inbound > 0 || bytes.outbound > 0 else { return nil }
        return Sample(pid: pid, name: String(key[..<dot]), bytesIn: bytes.inbound, bytesOut: bytes.outbound)
    }

    private static func counters(_ columns: [Substring]) -> (inbound: UInt64, outbound: UInt64)? {
        guard columns.count >= 3, let inbound = UInt64(columns[1]), let outbound = UInt64(columns[2]) else { return nil }
        return (inbound, outbound)
    }
}
