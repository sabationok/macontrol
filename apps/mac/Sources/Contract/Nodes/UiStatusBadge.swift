import Foundation

/// Стан словом з крапкою: «● Активна».
struct UiStatusBadge: Decodable, Hashable {
    var label: String
    var tone: UiTone
}
