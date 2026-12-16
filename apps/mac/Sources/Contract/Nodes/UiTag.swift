import Foundation

/// Мітка-чип без дії.
struct UiTag: Decodable, Hashable {
    var label: String
    var tone: UiTone?
}
