import Foundation

struct UiRow: Decodable, Hashable {
    var id: String
    var label: String
    var value: String?
    var hint: String?
    var icon: UiIcon?
    var prominent: Bool?
    var dot: UiDot?
    /// Кінець зворотного відліку (ISO). Рендерер сам рахує H:MM:SS щосекунди.
    var countdownTo: Date?
    var control: UiControl?
    var compare: UiCompare?
    /// Одиниця значення («МБ»): плитка ставить її дрібно біля назви, рядок — після значення.
    var unit: String?
}
