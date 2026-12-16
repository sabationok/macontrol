import SwiftUI

/// Port of `FormDialog`'s fields in `web/src/sdui/use-run-action.tsx`: `.u-field` with the label above, the notes and
/// the error (after the first submit) or the hint below. `fields` are the visible ones (`UiForm.visible`).
struct FormFields: View {
    let form: UiForm
    let fields: [UiFormField]
    @Binding var values: [String: String]
    let touched: Bool
    /// The invoking action's params: an `action` row sends its own action with them merged in.
    let ctx: [String: UiScalar]?
    let send: SendEvent?
    @EnvironmentObject private var runner: RunAction
    @Environment(\.umbra) private var theme

    static func errors(_ fields: [UiFormField], _ values: [String: String]) -> [String: String] {
        var out: [String: String] = [:]
        for f in fields {
            let v = values[f.name] ?? ""
            if f.kind == "action" { continue }
            if f.kind == "duration", let spec = f.duration {
                let minutes = Double(v.trimmingCharacters(in: .whitespaces))
                if minutes == 0 && spec.off != nil { continue }
                if let minutes, minutes >= spec.minMinutes, minutes <= spec.maxMinutes { continue }
                out[f.name] = f.limitLabel ?? "Поза межами"
            } else if f.required == true && v.trimmingCharacters(in: .whitespaces).isEmpty { out[f.name] = "Обовʼязкове поле" }
            else if let min = f.minLength, v.count < min { out[f.name] = "Щонайменше \(min) символів" }
            else if let other = f.sameAs, v != values[other] { out[f.name] = "Значення не збігаються" }
            else if f.kind == "number", !v.trimmingCharacters(in: .whitespaces).isEmpty || f.required == true,
                    let error = fieldError(f.kind, v, min: f.min, max: f.max) { out[f.name] = error }
            else if f.wholeNumbersOnly == true, Int(v.trimmingCharacters(in: .whitespaces)) == nil {
                out[f.name] = "Введи ціле число"
            }
        }
        return out
    }

    var body: some View {
        let errors = Self.errors(fields, values)
        VStack(alignment: .leading, spacing: 12) {
            if let badge = form.badge { Badge(badge, tone: .accent) }
            if let subtitle = form.subtitle { Text(subtitle).font(Umbra.Font.xs).foregroundStyle(.secondary) }
            ForEach(Array(fields.enumerated()), id: \.element.name) { index, f in
                if let section = f.section, section != fields[safe: index - 1]?.section {
                    VStack(alignment: .leading, spacing: 10) {
                        if index > 0 { Divider() }
                        Text(section).font(Umbra.Font.caps).foregroundStyle(.primary)
                    }
                    .padding(.top, index == 0 ? 0 : 10)
                }
                field(f, error: touched || (f.sameAs != nil && !(values[f.name] ?? "").isEmpty) ? errors[f.name] : nil)
            }
        }
        .frame(minWidth: 320)
    }

    @ViewBuilder
    private func field(_ f: UiFormField, error: String?) -> some View {
        let binding = Binding(get: { values[f.name] ?? "" }, set: { values[f.name] = $0 })
        let optionNote = f.kind == "select" ? f.options?.first { $0.value == values[f.name] }?.note : nil
        // A hint or note is a tooltip next to the label, never a line under the field (owner, 2026-12-11).
        let tip = [optionNote, f.note, f.hint].compactMap { $0 }.joined(separator: " ")
        VStack(alignment: .leading, spacing: 6) {
            switch f.kind {
            case "action":
                if let act = f.action {
                    HStack {
                        label(f, tip)
                        Spacer(minLength: 8)
                        Button(act.label) { fire(act) }
                            .buttonStyle(.umbra(act.variant.umbra, size: .small))
                            .disabled(act.disabled ?? false)
                    }
                }
            case "select":
                label(f, tip)
                Select(f.label, selection: binding, options: (f.options ?? []).map {
                    Option($0.value, $0.label, disabled: $0.disabled ?? false)
                })
            case "time":
                HStack {
                    label(f, tip)
                    Spacer()
                    TimeField(value: binding.wrappedValue, title: f.label, confirmLabel: f.confirmLabel) {
                        binding.wrappedValue = $0
                    }
                }
            case "duration":
                if let spec = f.duration {
                    HStack(spacing: 12) {
                        label(f, tip)
                        Spacer(minLength: 8)
                        DurationField(spec: spec, minutes: binding)
                    }
                }
            default:
                if f.isCompact {
                    HStack(spacing: 12) {
                        label(f, tip)
                        Spacer(minLength: 8)
                        TextField(f.label, text: binding, placeholder: "", hint: nil, error: nil, secure: false, unit: f.unit)
                            .frame(width: 96)
                    }
                } else {
                    TextField(f.label, text: binding, placeholder: f.placeholder ?? "", hint: nil,
                              error: error, secure: f.kind == "password", unit: f.unit)
                }
            }
            if let error, f.kind == "select" || f.kind == "duration" || f.isCompact { Text(error).font(Umbra.Font.xs).foregroundStyle(theme.palette.danger) }
        }
    }

    /// The field's label; a hint or note is the tooltip of an info mark next to it.
    private func label(_ f: UiFormField, _ tip: String) -> some View {
        HStack(spacing: 4) {
            Text(f.label).font(Umbra.Font.xs).foregroundStyle(.secondary)
            if !tip.isEmpty { Image(systemName: "info.circle").font(Umbra.Font.xs).foregroundStyle(theme.palette.fg3).help(tip) }
        }
    }

    /// An `action` row: its own action through `RunAction.run` (its confirm, form and Touch ID apply), with the invoking
    /// action's params merged over its own (as the web).
    private func fire(_ item: UiMenuItem) {
        guard let send else { return }
        var item = item
        item.action.params = (item.action.params ?? [:]).merging(ctx ?? [:]) { $1 }
        runner.run(fromMenuItem(item), send: send)
    }
}

extension UiFormField {
    /// A short numeric input (a few digits): one row, narrow input on the right. Same rule as web `isCompactField`.
    var isCompact: Bool {
        guard kind == "number", let max else { return false }
        return String(Int(max)).count <= 5
    }
}

extension UiForm {
    /// The fields whose `show` (a `UiShow` over `ctx` = the invoking action's params) lets them in; web `isShown({ctx}, show)`.
    func visible(for params: [String: UiScalar]?) -> [UiFormField] {
        let ctx = JSONValue.object(["ctx": .object((params ?? [:]).mapValues { scalar -> JSONValue in
            switch scalar {
            case .string(let v): .string(v)
            case .number(let v): .number(v)
            case .bool(let v): .bool(v)
            }
        })])
        return fields.filter { AppStateJSON.isShown(ctx, $0.show) }
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? { indices.contains(index) ? self[index] : nil }
}
