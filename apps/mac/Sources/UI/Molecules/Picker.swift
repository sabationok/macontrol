// TEMP umbra shim — target: Umbra/Molecules/Picker
// TEMP app shim — target: Umbra `Picker` (swift-umbra-lib), the web's `ui-shim/Picker.tsx`. TODO(cleanup): upstream it
// to the lib with the next batch, then delete this file.
import SwiftUI

/// Two-level picker: groups as a short `Segmented`, the options of the chosen group as a menu `Select`, then the chosen
/// option's detail (status badge, one info line, the gear of its own action) and the hint as a note. Both switches are
/// view state only, seeded from `selected`. One group hides the segmented control, one option hides the select.
struct Picker: View {
    let label: String?
    let groups: [UiPickerGroup]
    let hint: String?
    /// Gears by `<group>.<option>`.
    let actions: [String: UiMenuItem]
    /// Runs an option's own action (the gear).
    let onAction: (UiMenuItem) -> Void
    @State private var group: String
    @State private var option: String
    @Environment(\.umbra) private var theme

    init(label: String?, selected: UiPicker.Selected, groups: [UiPickerGroup], hint: String?, actions: [String: UiMenuItem],
         onAction: @escaping (UiMenuItem) -> Void) {
        self.label = label
        self.groups = groups
        self.hint = hint
        self.actions = actions
        self.onAction = onAction
        _group = State(initialValue: selected.group)
        _option = State(initialValue: selected.option)
    }

    private var current: UiPickerGroup? { groups.first { $0.value == group } ?? groups.first }
    private var chosen: UiPickerOption? { current?.options.first { $0.value == option } ?? current?.options.first }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let current {
                if let label { Text(label).font(Umbra.Font.xs).foregroundStyle(theme.palette.fg3) }
                if groups.count > 1 {
                    Segmented(selection: Binding(get: { current.value }, set: pickGroup),
                              options: groups.map { Option($0.value, $0.label) })
                        .fixedSize()
                }
                if current.options.count > 1 {
                    Select(current.label, selection: Binding(get: { chosen?.value ?? "" }, set: { option = $0 }),
                           options: current.options.map { Option($0.value, $0.label) }, style: .menu)
                        .fixedSize()
                }
                if let chosen { detail(chosen) }
            }
            if let hint { Text(hint).font(Umbra.Font.xs).foregroundStyle(theme.palette.fg3) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
    }

    @ViewBuilder
    private func detail(_ chosen: UiPickerOption) -> some View {
        HStack(spacing: 8) {
            if let status = chosen.status { Badge(status.label, tone: status.tone.umbra) }
            if let info = chosen.info { Text(info).font(Umbra.Font.sm).foregroundStyle(theme.palette.fg2) }
            if let action = actions["\(current?.value ?? "").\(chosen.value)"] {
                IconButton("gearshape", label: action.label) { onAction(action) }
                    .disabled(action.disabled ?? false)
            }
        }
    }

    private func pickGroup(_ next: String) {
        group = next
        option = groups.first { $0.value == next }?.options.first?.value ?? ""
    }
}
