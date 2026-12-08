import Foundation
import Network
import SystemConfiguration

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

    /// MAC шлюзу за замовчуванням. Спершу підпис мережі, який macOS сама веде в SystemConfiguration
    /// (`State:/Network/Service/<основна>/IPv4` → `NetworkSignature`, «IPv4.RouterHardwareAddress=…»): його видно без
    /// дозволів. `arp` — запасний шлях: таблицю ARP macOS ховає від процесу без дозволу «Локальна мережа».
    static func gatewayMac() -> String? {
        if let mac = signatureMac() { return mac }
        let route = Shell.run("/sbin/route", ["-n", "get", "default"])
        guard route.succeeded,
              let gateway = route.lines.first(where: { $0.contains("gateway:") })?
                .split(separator: ":", maxSplits: 1).last?.trimmingCharacters(in: .whitespaces),
              gateway.range(of: #"^\d+\.\d+\.\d+\.\d+$"#, options: .regularExpression) != nil
        else { return nil }
        let arp = Shell.run("/usr/sbin/arp", ["-n", gateway])
        guard arp.succeeded else {
            WorkerLog.write("network: no router MAC (no signature, arp \(arp.status))")
            return nil
        }
        return normalized(arp.output)
    }

    private static func signatureMac() -> String? {
        guard let store = SCDynamicStoreCreate(nil, "mc-worker" as CFString, nil, nil),
              let global = SCDynamicStoreCopyValue(store, "State:/Network/Global/IPv4" as CFString) as? [String: Any],
              let service = global["PrimaryService"] as? String,
              let ipv4 = SCDynamicStoreCopyValue(store, "State:/Network/Service/\(service)/IPv4" as CFString) as? [String: Any],
              let signature = ipv4["NetworkSignature"] as? String,
              let part = signature.split(separator: ";").first(where: { $0.hasPrefix("IPv4.RouterHardwareAddress=") })
        else { return nil }
        return normalized(String(part))
    }

    /// Перший MAC у тексті; без провідних нулів («a4:2b:b0:1:2:1c») вирівнюємо, щоб ключ був один.
    private static func normalized(_ text: String) -> String? {
        guard let match = text.range(of: #"([0-9a-f]{1,2}:){5}[0-9a-f]{1,2}"#, options: [.regularExpression, .caseInsensitive]) else { return nil }
        return text[match].split(separator: ":").map { $0.count == 1 ? "0\($0)" : String($0) }.joined(separator: ":").lowercased()
    }
}
