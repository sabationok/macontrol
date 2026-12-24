import Foundation

/// Підтвердження перед дією.
struct UiConfirm: Decodable, Hashable {
    var title: String
    var text: String
    var ok: String
}
