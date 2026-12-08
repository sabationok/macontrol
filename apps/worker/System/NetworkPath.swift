import Foundation
import Network

/// Чи поточна мережа дорога: macOS позначає так хотспот iPhone і мобільний інтернет (`isExpensive`) і мережі в
/// «Режимі низького трафіку» (`isConstrained`). nil — ще невідомо. Рішення, що з цим робити, за сервером.
final class NetworkPath {
    private let monitor = NWPathMonitor()
    private(set) var costly: Bool?
    var onChange: (() -> Void)?

    init() {
        monitor.pathUpdateHandler = { [weak self] path in
            let costly = path.status == .satisfied ? (path.isExpensive || path.isConstrained) : nil
            DispatchQueue.main.async {
                guard let self, self.costly != costly else { return }
                self.costly = costly
                self.onChange?()
            }
        }
        monitor.start(queue: DispatchQueue(label: "macontrol.network-path"))
    }
}
