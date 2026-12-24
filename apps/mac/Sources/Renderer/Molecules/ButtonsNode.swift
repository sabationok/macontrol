import SwiftUI

/// `ButtonsNode`: `grid-template-columns: repeat(auto-fit, minmax(120px, 1fr))`, gap 8, padding 12 — full-width
/// buttons that wrap to the next line when there is no room.
struct ButtonsNode: View {
    let buttons: [UiButton]
    let send: SendEvent
    @EnvironmentObject private var runner: RunAction
    @Environment(\.sduiOpen) private var opener

    var body: some View {
        FitGrid(minimum: 120, spacing: 8) {
            ForEach(buttons) { button in
                Button { if let route = button.open { opener.open(route) } else { runner.run(fromButton(button), send: send) } } label: {
                    Text(button.label).frame(maxWidth: .infinity)
                }
                .buttonStyle(.umbra(button.variant.umbra))
                .disabled((button.disabled ?? false) || (button.open.map { !opener.can($0) } ?? false))
            }
        }
        .padding(12)
    }
}
