import Foundation

/// Картка елемента: заголовок (назва; праворуч статус, керування, дії), теги, значення для копіювання, коментар.
struct UiItem: Decodable, Hashable {
    struct Copy: Decodable, Hashable {
        var value: String
        var label: String?
    }

    var id: String
    var title: String
    var icon: UiIcon?
    var subtitle: String?
    var status: UiStatusBadge?
    /// Компактні значки праворуч поруч, у порядку масиву, після `status`.
    var badges: [UiStatusBadge]?
    var tags: [UiTag]?
    var copy: Copy?
    var comment: String?
    var meter: UiItemMeter?
    var control: UiControl?
    var actions: [UiMenuItem]?
    /// Сирі значення запису для груп, пошуку й сортування; не малюються.
    var data: [String: JSONValue]?
    /// Сторінка, яку відкриває картка (`UiPage.detail`).
    var open: String?
    /// Іконки-кнопки в заголовку: посилання або дія.
    var tools: [UiItemTool]?
    /// Шестірня після `tools`: пункт дії з формою / auth (контекст — у `action.params`).
    var gear: UiMenuItem?

    private enum CodingKeys: String, CodingKey {
        case id, title, icon, subtitle, status, badges, tags, copy, comment, meter, control, actions, data, open, tools, gear
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        icon = try c.decodeIfPresent(UiIcon.self, forKey: .icon)
        subtitle = try c.decodeIfPresent(String.self, forKey: .subtitle)
        status = try c.decodeIfPresent(UiStatusBadge.self, forKey: .status)
        badges = try? c.decodeIfPresent([UiStatusBadge].self, forKey: .badges)
        tags = try c.decodeIfPresent([UiTag].self, forKey: .tags)
        copy = try c.decodeIfPresent(Copy.self, forKey: .copy)
        comment = try c.decodeIfPresent(String.self, forKey: .comment)
        meter = try? c.decodeIfPresent(UiItemMeter.self, forKey: .meter)
        control = try c.decodeIfPresent(UiControl.self, forKey: .control)
        actions = try c.decodeIfPresent([UiMenuItem].self, forKey: .actions)
        data = try c.decodeIfPresent([String: JSONValue].self, forKey: .data)
        open = try c.decodeIfPresent(String.self, forKey: .open)
        tools = try c.decodeIfPresent([UiItemTool].self, forKey: .tools)
        gear = try c.decodeIfPresent(UiMenuItem.self, forKey: .gear)
    }
}

extension UiItem: UiRecordFields {
    func field(_ name: String) -> JSONValue? {
        switch name {
        case "id": .string(id)
        case "title", "label": .string(title)
        case "comment": comment.map(JSONValue.string)
        case "open": open.map(JSONValue.string)
        case "copy": copy.map { .string($0.value) }
        default: nil
        }
    }
}
