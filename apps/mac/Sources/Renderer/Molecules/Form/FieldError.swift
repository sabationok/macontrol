import Foundation

/// Port of `web/src/sdui/field-error.ts`: the check before a value is written, the same for an input row and a number
/// field of a form. Only `number` is checked; nil means valid.
func fieldError(_ kind: String, _ text: String, min: Double?, max: Double?) -> String? {
    guard kind == "number" else { return nil }
    let trimmed = text.trimmingCharacters(in: .whitespaces)
    if trimmed.isEmpty { return "Введи число" }
    guard let n = Double(trimmed), n.isFinite else { return "Лише число" }
    if let min, n < min { return "Не менше \(numberText(min))" }
    if let max, n > max { return "Не більше \(numberText(max))" }
    return nil
}

/// A number as the web's template string shows it: no `.0` on whole numbers.
func numberText(_ n: Double) -> String {
    n.rounded() == n && abs(n) < 1e15 ? String(Int(n)) : String(n)
}
