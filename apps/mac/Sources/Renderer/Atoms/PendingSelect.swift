import SwiftUI

/// Server changes stay dimmed until acknowledged or timed out. Session drafts update immediately.
struct PendingSelect: View {
    let label: String, value: String, options: [UiOption], disabled: Bool, menu: Bool
    let custom: UiSelectCustom?
    let isDraft: Bool
    let change: (String) -> Void
    @EnvironmentObject private var runner: RunAction
    @Environment(\.umbra) private var theme
    @State private var pending: String?
    @State private var wheel = false

    private enum Pick: Hashable {
        case value(String)
        case custom
    }

    private var current: String { pending ?? value }

    private var choices: [Option<Pick>] {
        var items = options.map { Option(Pick.value($0.value), $0.label, disabled: $0.disabled ?? false) }
        if let custom, custom.variant != .unsupported {
            if !current.isEmpty && !options.contains(where: { $0.value == current }) {
                items.append(Option(.value(current), customLabel(custom)))
            }
            items.append(Option(.custom, custom.label))
        }
        return items
    }

    private func pick(_ choice: Pick) {
        switch choice {
        case .value(let next): apply(next)
        case .custom:
            guard let custom else { return }
            switch custom.variant {
            case .number(let min, let max, let unit): askNumber(custom, min: min, max: max, unit: unit)
            case .duration: wheel = true
            case .unsupported: break
            }
        }
    }

    /// How a value outside the options reads in the list.
    private func customLabel(_ custom: UiSelectCustom) -> String {
        switch custom.variant {
        case .number(_, _, let unit): current + unit
        case .duration: Int(current).map(DurationWheelModel.label) ?? current
        case .unsupported: current
        }
    }

    private func askNumber(_ custom: UiSelectCustom, min: Double, max: Double, unit: String) {
        let field = UiFormField(name: "value", label: custom.field, kind: "number", value: current,
                                required: true, min: min, max: max, step: 1,
                                wholeNumbersOnly: true, unit: unit)
        runner.present(UiForm(title: custom.title, fields: [field])) { values in
            guard let raw = values[field.name], let number = Int(raw.trimmingCharacters(in: .whitespaces)) else { return }
            apply(String(number))
        }
    }

    @ViewBuilder private var durationSheet: some View {
        if let custom, case .duration(let min, let max, let step) = custom.variant {
            DurationWheel(title: custom.title, value: Int(current), min: min, max: max, step: step,
                          onConfirm: { apply(String($0)) }, onClose: { wheel = false })
                .background(theme.palette.surface1)
                .environment(\.umbra, theme)
        }
    }

    private func apply(_ next: String) {
        guard next != value else { return }
        if !isDraft {
            pending = next
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { if pending == next { pending = nil } }
        }
        change(next)
    }

    var body: some View {
        Select(label, selection: Binding(get: { .value(current) }, set: pick), options: choices,
               style: menu ? .menu : .list)
            .opacity(pending == nil ? 1 : 0.5)
            .disabled(disabled || pending != nil)
            .onChange(of: value) { _, next in if next == pending { pending = nil } }
            .sheet(isPresented: $wheel) { durationSheet }
            .onChange(of: wheel) { _, shown in runner.sheet(opened: shown) }
            .onDisappear { if wheel { runner.sheet(opened: false) } }
    }
}
