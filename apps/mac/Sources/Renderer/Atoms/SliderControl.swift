import SwiftUI

/// `Slider` + `.u-row-value` (34 pt): keeps the dragged value locally, sends it on release.
struct SliderControl: View {
    let label: String
    let range: ClosedRange<Double>
    let step: Double?
    let action: UiAction
    let send: SendEvent
    @State private var value: Double

    init(label: String, value: Double, range: ClosedRange<Double>, step: Double?, action: UiAction, send: @escaping SendEvent) {
        self.label = label
        self.range = range
        self.step = step
        self.action = action
        self.send = send
        _value = State(initialValue: value)
    }

    var body: some View {
        Slider(label, value: $value, in: range, step: step, showsValue: true) { v in
            var a = action
            a.params = (a.params ?? [:]).merging(["value": .number(v)]) { $1 }
            send(.action(a))
        }
        .frame(width: 160 + 10 + 34)
    }
}
