import Foundation

/// The Debug reporter of the app's transport (owner, 2026-12-10): the server keeps the only journal; the app reports
/// only what the server cannot see (a line that did not go out, a page answered from the cache, a page or node it
/// could not draw), and only while the server records the Mac (`debug.live.recording.mac`). No journal of its own.
@MainActor
final class DebugReporter {
    static let shared = DebugReporter()
    /// Reports waiting for the socket; beyond this new ones are dropped (the server still sees its own half).
    private let queueMax = 50
    private var recording = false
    private var queue: [UiAction] = []
    /// Sends one event; false — it did not go out (no socket).
    var sender: ((UiEvent) -> Bool)?

    func sync(_ state: JSONValue?) {
        recording = AppStateJSON.read(state, "debug.live.recording.mac") == .bool(true)
        if recording { flush() } else { queue.removeAll() }
    }

    /// Id of a request or an action: the server writes it into its journal next to its own records.
    static func correlationId() -> String {
        "mac-\(String(Int(Date().timeIntervalSince1970 * 1000), radix: 36))-\(String(Int.random(in: 0..<46_656), radix: 36))"
    }

    func report(kind: String, name: String, correlationId: String? = nil, message: String? = nil) {
        guard recording, queue.count < queueMax else { return }
        var params: [String: UiScalar] = ["kind": .string(kind), "name": .string(name)]
        if let correlationId { params["correlationId"] = .string(correlationId) }
        if let message { params["message"] = .string(String(message.prefix(500))) }
        queue.append(UiAction(module: "debug", name: "client", params: params))
        flush()
    }

    /// Sends what waits; stops at the first line that did not go out and keeps the rest for the next connect.
    func flush() {
        guard recording, let sender else { return }
        while let action = queue.first {
            guard sender(.action(action)) else { return }
            queue.removeFirst()
        }
    }
}
