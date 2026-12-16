import Foundation

/// A tone this client does not know is gray, not a failed tree.
enum UiTone: String, Codable {
    case accent, green, orange, red, gray, indigo, yellow

    init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = UiTone(rawValue: raw) ?? .gray
    }
}
