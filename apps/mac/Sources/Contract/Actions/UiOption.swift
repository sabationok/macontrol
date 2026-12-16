import Foundation

struct UiOption: Codable, Hashable {
    var value: String
    var label: String
    /// Опцію видно, але вибрати не можна (транспорт, вимкнений у своєму модулі).
    var disabled: Bool?
    /// Пояснення під вибором, коли саме ця опція вибрана.
    var note: String?
}
