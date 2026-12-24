import Combine
import Foundation

/// Socket events have no individual acknowledgement. Wait for the module echo, a full
/// refresh or an error. As in PendingSelect, recover if a write produces no change.
@MainActor
final class PendingControl: ObservableObject {
    static let updates = PassthroughSubject<Set<String>?, Never>()
    @Published private(set) var busy = false
    private var subscription: AnyCancellable?

    func perform(module: String, send: () -> Void) {
        guard !busy else { return }
        busy = true
        subscription = Self.updates
            .filter { $0?.contains(module) ?? true }
            .first()
            .timeout(.seconds(5), scheduler: DispatchQueue.main)
            .sink(receiveCompletion: { [weak self] _ in self?.busy = false }, receiveValue: { _ in })
        send()
    }
}
