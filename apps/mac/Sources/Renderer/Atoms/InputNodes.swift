import SwiftUI

/// Port of the web `InputNode` / `ProgressNode` (`web/src/sdui/node-view.tsx`), drawn with Umbra `Row` + `InlineField`
/// and `Meter`.

/// `InputNode`: a time, text or number field in a row. Typing keeps a local draft; Return or leaving the field writes it when
/// it changed and is valid, Esc drops it. The check error replaces the hint, as on the web.
struct InputNode: View {
    @StateObject private var request = PendingControl()
    let node: UiInput
    let send: SendEvent
    /// What is typed and not yet confirmed by the server: kept until the state brings the new value, so the field does
    /// not flash the old one. A rejected write leaves the draft on screen.
    @State private var draft: String?

    private var saved: String {
        switch node.value {
        case .string(let s): s
        case .number(let n): numberText(n)
        case .bool(let b): b ? "true" : "false"
        case nil: ""
        }
    }

    var body: some View {
        let text = draft ?? saved
        let error = draft == nil ? nil : fieldError(node.kind.rawValue, text, min: node.min, max: node.max)
        Row(node.label, hint: node.hint, error: error, symbol: node.icon?.symbol, tone: node.icon?.tone.umbra) {
            if node.kind == .time {
                TimeField(value: saved, title: node.label, confirmLabel: node.confirmLabel) { next in
                    request.perform(module: node.module) { send(.setting(node.setting, .string(next))) }
                }
                .disabled(node.disabled == true || request.busy)
            } else {
                InlineField(node.label, text: Binding(get: { text }, set: { draft = $0 }), placeholder: node.placeholder ?? "",
                            unit: node.unit, invalid: error != nil, onCommit: { commit(error) }, onCancel: { draft = nil })
                    .disabled(node.disabled ?? false)
            }
        }
        .onChange(of: saved) { draft = nil }
    }

    private func commit(_ error: String?) {
        guard let value = draft, error == nil else { return }
        guard value != saved else { draft = nil; return }
        if node.kind == .number, let n = Double(value.trimmingCharacters(in: .whitespaces)) {
            send(.setting(node.setting, .number(n)))
        } else {
            send(.setting(node.setting, .string(value)))
        }
    }
}

/// `ProgressNode`: «used of the limit». Past `alertAt` the bar is red, past `warnAt` yellow, otherwise the node's tone.
struct ProgressNode: View {
    let node: UiProgress
    var send: SendEvent = { _ in }

    var body: some View {
        if let expand = node.expand {
            AccordionRow(expanded: expand.expanded ?? false) {
                meter
            } content: {
                ForEach(expand.children) { NodeView(node: $0, send: send) }
            }
        } else {
            meter
        }
    }

    @ViewBuilder private var meter: some View {
        let share = node.max > 0 ? Swift.min(Swift.max(node.value / node.max, 0), 1) : 0
        let tone: UiTone = if let alert = node.alertAt, share >= alert { .red }
            else if let warn = node.warnAt, share >= warn { .yellow }
            else { node.tone ?? .accent }
        Meter(node.label, share: share, valueLabel: node.valueLabel, hint: node.hint, symbol: node.icon?.symbol,
              iconTone: node.icon?.tone.umbra, tone: tone.umbra)
    }
}
