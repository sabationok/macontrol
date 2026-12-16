import Foundation

struct UiStatus: Decodable, Hashable {
    var id: String
    var label: String
    var hint: String?
    var icon: UiIcon?
    var tone: UiTone
    var value: String?
    var countdownTo: Date?
}
