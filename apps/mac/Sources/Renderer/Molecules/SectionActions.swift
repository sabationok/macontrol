import SwiftUI

/* ---------- section ---------- */

/// One action: a small button; two or more: `MenuOf`. The server already resolved the list by state; `scope: mac`
/// items are active here (the Mac is that scope).
struct SectionActions: View {
    let actions: [UiMenuItem]
    let send: SendEvent
    @EnvironmentObject private var runner: RunAction

    var body: some View {
        if actions.count == 1, let first = actions.first {
            Button(first.label) { runner.run(fromMenuItem(first), send: send) }
                .buttonStyle(.umbra(first.variant.umbra, size: .small))
                .disabled(first.disabled ?? false)
                .help(first.hint ?? "")
        } else if !actions.isEmpty {
            MenuOf(items: actions, send: send)
        }
    }
}
