// TEMP umbra shim — target: Umbra/Atoms/DurationField
// TEMP app shim — target: Umbra `DurationField` (swift-umbra-lib), as the web's one in use-run-action.tsx.
// TODO(cleanup): upstream it to the lib with the next batch, then delete this file.
import SwiftUI

/// A duration in minutes (the value is a string of minutes, '0' = off): a number, a unit select and, with `spec.off`,
/// a toggle for «off». The written value is clamped to `spec.minMinutes ... spec.maxMinutes`.
struct DurationField: View {
    let spec: UiDurationSpec
    @Binding var minutes: String
    @State private var unit: UiDurationSpec.Unit
    @State private var text: String
    @State private var off: Bool

    init(spec: UiDurationSpec, minutes: Binding<String>) {
        self.spec = spec
        _minutes = minutes
        let total = Double(minutes.wrappedValue) ?? 0
        let unit = Self.split(total, spec.units)
        _unit = State(initialValue: unit)
        _text = State(initialValue: Self.amountText(total / unit.minutes))
        _off = State(initialValue: total == 0 && spec.off != nil)
    }

    var body: some View {
        HStack(spacing: 8) {
            if off, let label = spec.off {
                Text(label).font(Umbra.Font.body).foregroundStyle(.secondary)
            } else {
                TextField("Тривалість", text: Binding(get: { text }, set: { typed in text = typed; write(typed) }))
                    .frame(width: 90)
                if spec.units.count > 1 {
                    Select("Одиниця", selection: Binding(get: { unit }, set: { next in
                        let current = Double(text.replacingOccurrences(of: ",", with: ".")) ?? 0
                        let total = current * unit.minutes
                        unit = next
                        text = Self.amountText(clamp(total) / next.minutes)
                        write(text)
                    }), options: spec.units.map { Option($0, $0.label) }, style: .menu)
                    .fixedSize()
                } else if let only = spec.units.first {
                    Text(only.label).font(Umbra.Font.body).foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 0)
            if let label = spec.off {
                Button(off ? "Задати" : label) {
                    off.toggle()
                    if off { minutes = "0" } else {
                        text = Self.amountText(spec.minMinutes / unit.minutes)
                        write(text)
                    }
                }
                .buttonStyle(.umbra(.ghost, size: .small))
            }
        }
        .onAppear { if off && minutes != "0" { minutes = "0" } }
        .onChange(of: minutes) { sync($0) }
    }

    /// The bound minutes changed from outside (a reset, another field): text, unit and off follow it. Our own writes
    /// already match, so they change nothing; an empty value is mid-typing and is left alone.
    private func sync(_ value: String) {
        guard !value.isEmpty, let total = Double(value) else { return }
        if total == 0, spec.off != nil {
            off = true
            return
        }
        off = false
        let typed = Double(text.replacingOccurrences(of: ",", with: ".")) ?? .nan
        guard (typed * unit.minutes).rounded() != total else { return }
        let next = Self.split(total, spec.units)
        unit = next
        text = Self.amountText(total / next.minutes)
    }

    private func clamp(_ total: Double) -> Double { min(max(total, spec.minMinutes), spec.maxMinutes) }

    /// Typed text to minutes, clamped; text that is not a number leaves an empty value (the form shows the limit).
    private func write(_ typed: String) {
        guard let amount = Double(typed.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")), amount.isFinite else {
            minutes = ""
            return
        }
        minutes = numberText(clamp((amount * unit.minutes).rounded()))
    }

    /// The largest unit the value divides by evenly; the smallest allowed one otherwise.
    private static func split(_ total: Double, _ units: [UiDurationSpec.Unit]) -> UiDurationSpec.Unit {
        let sorted = units.sorted { $0.minutes > $1.minutes }
        return sorted.first { total > 0 && total.truncatingRemainder(dividingBy: $0.minutes) == 0 } ?? sorted.last ?? .min
    }

    private static func amountText(_ amount: Double) -> String { numberText((amount * 100).rounded() / 100) }
}

private extension UiDurationSpec.Unit {
    var minutes: Double { switch self { case .min: 1; case .hour: 60; case .day: 1440 } }
    var label: String { switch self { case .min: "хв"; case .hour: "год"; case .day: "дн" } }
}
