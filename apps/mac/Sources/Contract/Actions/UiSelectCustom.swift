import Foundation

/// The «Свій…» entry of a select: the labels, and what the entry asks for (`variant.kind`).
struct UiSelectCustom: Decodable, Hashable {
    let label, title, field: String
    let variant: Variant

    enum Variant: Hashable {
        /// A hand-typed number in the form dialog.
        case number(min: Double, max: Double, unit: String)
        /// Minutes picked on the drum wheel of hours and minutes.
        case duration(min: Int, max: Int, step: Int)
        /// A kind from a newer server: the entry is not offered.
        case unsupported
    }

    private enum Keys: String, CodingKey { case label, title, field, variant }
    private enum VariantKeys: String, CodingKey { case kind, min, max, unit, step }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        label = try c.decode(String.self, forKey: .label)
        title = try c.decode(String.self, forKey: .title)
        field = try c.decode(String.self, forKey: .field)
        let v = try c.nestedContainer(keyedBy: VariantKeys.self, forKey: .variant)
        switch try v.decode(String.self, forKey: .kind) {
        case "number":
            variant = .number(min: try v.decode(Double.self, forKey: .min), max: try v.decode(Double.self, forKey: .max),
                              unit: try v.decode(String.self, forKey: .unit))
        case "duration":
            variant = .duration(min: try v.decode(Int.self, forKey: .min), max: try v.decode(Int.self, forKey: .max),
                                step: max(1, try v.decode(Int.self, forKey: .step)))
        default:
            variant = .unsupported
        }
    }
}
