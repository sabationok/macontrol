import SwiftUI

/// A select that shows the picked value at once and stays dimmed (pending) until the server's state carries it,
/// or for at most 5 s; the value itself always comes from the server.
struct PendingSelect: View {
    let label: String, value: String, options: [UiOption], disabled: Bool, menu: Bool
    let change: (String) -> Void
    @State private var pending: String?

    var body: some View {
        Select(label, selection: Binding(get: { pending ?? value }, set: { next in
            guard next != value else { return }
            pending = next
            change(next)
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { if pending == next { pending = nil } }
        }), options: options.map { Option($0.value, $0.label, disabled: $0.disabled ?? false) },
           style: menu ? .menu : .list)
        .opacity(pending == nil ? 1 : 0.5)
        .disabled(disabled || pending != nil)
        .onChange(of: value) { _, next in if next == pending { pending = nil } }
    }
}
