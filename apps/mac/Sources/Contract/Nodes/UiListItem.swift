import Foundation

struct UiListItem: Codable, Hashable, Identifiable {
    var id: String
    var label: String
    var hint: String?
    var value: String?
    /// Колір крапки й заливки (`UiTone`); невідомий — без крапки.
    var tone: String?
    /// 0…1 — заливка рядка зліва направо.
    var share: Double?
    /// Коротка мітка біля назви.
    var chip: String?
    /// Сторінка, яку відкриває рядок (`UiPage.detail`). Mac поки не відкриває сторінок-шаблонів: поле лише читається.
    var open: String?
    /// Сирі значення рядка для сортування (`sorts[].by` = `data.total`); не малюються.
    var data: [String: JSONValue]?
}

extension UiListItem: UiRecordFields {
    func field(_ name: String) -> JSONValue? {
        switch name {
        case "id": .string(id)
        case "label": .string(label)
        case "hint": hint.map(JSONValue.string)
        case "value": value.map(JSONValue.string)
        case "tone": tone.map(JSONValue.string)
        case "share": share.map(JSONValue.number)
        case "chip": chip.map(JSONValue.string)
        case "open": open.map(JSONValue.string)
        default: nil
        }
    }
}
