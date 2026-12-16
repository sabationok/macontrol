import SwiftUI

/* ---------- rows & controls ---------- */

struct ControlView: View {
    let id: String
    let control: UiControl
    let label: String
    let send: SendEvent
    @StateObject private var request = PendingControl()
    @EnvironmentObject private var runner: RunAction
    /// Rows of the session (`target: .session`): the pick stays here until «Старт», no request and no pending.
    @ObservedObject private var draft = SessionDraft.shared

    var body: some View {
        switch control {
        case .toggle(let value, let disabled, let setting, let on, let off):
            let shown: Bool = {
                if let setting, case .bool(let picked)? = draft.value(setting) { return picked }
                return value
            }()
            Toggle(label, isOn: Binding(get: { shown }, set: { next in
                if let setting, SessionDraft.holds(setting) { draft.set(setting, .bool(next)) }
                else if let setting { send(.setting(setting, .bool(next))) }
                else if let action = next ? on : off { send(.action(action)) }
            })).toggleStyle(.umbra).labelsHidden().disabled(disabled)
        case .select(let value, let options, let disabled, let setting, _, let menu) where SessionDraft.holds(setting):
            let ref = setting!
            let shown: String = { if case .string(let picked)? = draft.value(ref) { return picked }; return value }()
            Select(label, selection: Binding(get: { shown }, set: { draft.set(ref, .string($0)) }),
                   options: options.map { Option($0.value, $0.label, disabled: $0.disabled ?? false) },
                   style: menu ? .menu : .list)
            .disabled(disabled)
        case .select(let value, let options, let disabled, let setting, let action, let menu):
            PendingSelect(label: label, value: value, options: options, disabled: disabled, menu: menu) { next in
                if let setting { send(.setting(setting, .string(next))) }
                else if var action {
                    action.params = (action.params ?? [:]).merging(["value": .string(next)]) { $1 }
                    send(.action(action))
                }
            }
        case .choice(let options, let disabled, let hint):
            ChoiceChips(options: options, label: \.label) { option in
                request.perform(module: option.action.module) { send(.action(option.action)) }
            }
            .disabled(disabled || request.busy)
            .help(disabled ? hint ?? "" : "")
        case .slider(let value, let min, let max, let step, let disabled, let action):
            SliderControl(label: label, value: value, range: min...max, step: step, action: action, send: send)
                .disabled(disabled)
        case .button(let button):
            Button(button.label) { runner.run(fromButton(button), send: send) }
                .buttonStyle(.umbra(button.variant.umbra, size: .small))
                .disabled(button.disabled ?? false)
        case .unsupported:
            EmptyView()
        }
    }
}
