import Foundation

/// Смуга заповнення «використано з ліміту»; `warnAt` / `alertAt` — частки, з яких колір жовтий / червоний.
struct UiProgress: Decodable, Hashable {
    var id: String
    var label: String
    var hint: String?
    var icon: UiIcon?
    var value: Double
    var max: Double
    var valueLabel: String?
    var tone: UiTone?
    var warnAt: Double?
    var alertAt: Double?
}
