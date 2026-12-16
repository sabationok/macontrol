import SwiftUI

/// `StatusNode`: a prominent row in the node's tone; the countdown (or value) on the right.
struct StatusNode: View {
    let node: UiStatus

    var body: some View {
        Ticking(active: node.countdownTo != nil) { now in
            Row(node.label, hint: node.hint, value: remaining(node.countdownTo, now) ?? node.value,
                     symbol: node.icon?.symbol, tone: node.icon?.tone.umbra ?? node.tone.umbra, prominent: true) {
                if node.icon == nil { Dot(node.tone.umbra) }
            }
        }
    }
}
