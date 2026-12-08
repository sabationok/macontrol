import Foundation
import Network

/// Поточна мережа для сервера: чи вона дорога — macOS позначає так хотспот iPhone і мобільний інтернет
/// (`isExpensive`) і мережі в «Режимі низького трафіку» (`isConstrained`) — і MAC роутера (шлюзу за замовчуванням),
/// за яким сервер впізнає мережу. nil — ще невідомо або мережі немає. Рішення, що з цим робити, за сервером.
final class NetworkPath {
    private let monitor = NWPathMonitor()
    private let queue = DispatchQueue(label: "macontrol.network-path")
    private(set) var costly: Bool?
    private(set) var routerMac: String?
    var onChange: (() -> Void)?

    init() {
        monitor.pathUpdateHandler = { [weak self] path in
            let satisfied = path.status == .satisfied
            let costly = satisfied ? (path.isExpensive || path.isConstrained) : nil
            // ARP-запис шлюзу зʼявляється не одразу після зміни мережі: друга спроба трохи згодом.
            let mac = satisfied ? Self.gatewayMac() : nil
            self?.publish(costly: costly, routerMac: mac)
            if satisfied && mac == nil {
                self?.queue.asyncAfter(deadline: .now() + 3) { self?.publish(costly: costly, routerMac: Self.gatewayMac()) }
            }
        }
        monitor.start(queue: queue)
    }

    private func publish(costly: Bool?, routerMac: String?) {
        DispatchQueue.main.async {
            guard self.costly != costly || self.routerMac != routerMac else { return }
            self.costly = costly
            self.routerMac = routerMac
            self.onChange?()
        }
    }

    /// MAC шлюзу за замовчуванням: `route -n get default` → IP шлюзу, далі `arp -n` → MAC. Без дозволів.
    static func gatewayMac() -> String? {
        guard let route = run("/sbin/route", ["-n", "get", "default"]),
              let gateway = route.split(separator: "\n").first(where: { $0.contains("gateway:") })?
                .split(separator: ":", maxSplits: 1).last?.trimmingCharacters(in: .whitespaces),
              gateway.range(of: #"^\d+\.\d+\.\d+\.\d+$"#, options: .regularExpression) != nil,
              let arp = run("/usr/sbin/arp", ["-n", gateway]),
              let match = arp.range(of: #"([0-9a-f]{1,2}:){5}[0-9a-f]{1,2}"#, options: [.regularExpression, .caseInsensitive])
        else { return nil }
        // arp пише без провідних нулів («a4:2b:b0:1:2:1c»): вирівнюємо, щоб ключ був один.
        return arp[match].split(separator: ":").map { $0.count == 1 ? "0\($0)" : String($0) }.joined(separator: ":").lowercased()
    }

    private static func run(_ path: String, _ args: [String]) -> String? {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: path)
        process.arguments = args
        let pipe = Pipe()
        process.standardOutput = pipe
        process.standardError = FileHandle.nullDevice
        do { try process.run() } catch { return nil }
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        return process.terminationStatus == 0 ? String(data: data, encoding: .utf8) : nil
    }
}
