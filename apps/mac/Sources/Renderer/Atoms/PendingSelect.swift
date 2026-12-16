import SwiftUI

/// Server changes stay dimmed until acknowledged or timed out. Session drafts update immediately.
struct PendingSelect: View {
    let label: String, value: String, options: [UiOption], disabled: Bool, menu: Bool
    let custom: UiCustomNumber?
    let isDraft: Bool
    let change: (String) -> Void
    @EnvironmentObject private var runner: RunAction
    @State private var pending: String?

    private enum Pick: Hashable {
        case value(String)
        case custom
    }

    private var current: String { pending ?? value }

    private var choices: [Option<Pick>] {
        var items = options.map { Option(Pick.value($0.value), $0.label, disabled: $0.disabled ?? false) }
        if let custom {
            if !current.isEmpty && !options.contains(where: { $0.value == current }) {
                items.append(Option(.value(current), current + custom.unit))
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
            let field = UiFormField(name: "value", label: custom.field, kind: "number", value: current,
                                    required: true, min: custom.min, max: custom.max, step: 1,
                                    wholeNumbersOnly: true, unit: custom.unit)
            runner.present(UiForm(title: custom.title, fields: [field])) { values in
                guard let raw = values[field.name], let number = Int(raw.trimmingCharacters(in: .whitespaces)) else { return }
                apply(String(number))
            }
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
    }
}
