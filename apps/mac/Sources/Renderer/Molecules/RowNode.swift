import SwiftUI

/// `.u-row`: icon, label over the hint (dot + hint · countdown), then the control, or the value when there is none.
struct RowNode: View {
    let node: UiRow
    let send: SendEvent

    var body: some View {
        Ticking(active: node.countdownTo != nil) { now in
            let hint = [node.hint, remaining(node.countdownTo, now)].compactMap { $0 }.filter { !$0.isEmpty }
                .joined(separator: " · ")
            Row(node.label, hint: hint.isEmpty ? nil : hint, value: node.control == nil ? node.value : nil,
                     symbol: node.icon?.symbol, tone: node.icon?.tone.umbra, prominent: node.prominent ?? false,
                     // A setting row is as tall with the default's caption as without it (owner, 2026-12-10).
                     reserveHint: node.control?.setting != nil) {
                HStack(spacing: 10) {
                    if let dot = node.dot { Dot(dot.tone.umbra) }
                    if let control = node.control { ControlView(id: node.id, control: control, label: node.label, send: send) }
                }
            }
        }
    }
}
