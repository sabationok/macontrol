import Foundation

struct UiItemMeter: Decodable, Hashable {
    var value: Double
    var max: Double
    var label: String?
    var warnAt: Double?
    var alertAt: Double?
}
