import Foundation

/// Список рядків (`type: 'list'`): записи, текст для порожнього, порядки на вибір над списком.
struct UiList: Decodable, Hashable {
    var id: String
    var items: [UiListItem]
    var empty: String?
    /// Сегмент «порядок» над списком, коли їх два і більше; вибраний — стан клієнта, спершу перший.
    var sorts: [UiItems.Sort]?

    private enum Keys: String, CodingKey { case id, items, empty, sorts }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        // A list bound to a state path that is null (not counted yet) is drawn empty, not a broken page.
        items = ((try? c.decodeIfPresent([Lossy<UiListItem>].self, forKey: .items)) ?? nil)?.compactMap(\.value) ?? []
        empty = try c.decodeIfPresent(String.self, forKey: .empty)
        sorts = (try? c.decodeIfPresent([UiItems.Sort].self, forKey: .sorts)) ?? nil
    }
}
