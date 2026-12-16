import Foundation

/// Елемент вузла `drillList`: рядок списку і вміст, що відкривається всередині.
struct UiDrillListItem: Decodable, Hashable, Identifiable {
    var id: String
    var title: String
    var subtitle: String?
    var end: UiStatusBadge?
    @LossyNodes var children: [UiNode]

    private enum Keys: String, CodingKey { case id, title, subtitle, end, children }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        subtitle = try? c.decodeIfPresent(String.self, forKey: .subtitle)
        end = try? c.decodeIfPresent(UiStatusBadge.self, forKey: .end)
        children = (try? c.decode(LossyNodes.self, forKey: .children))?.wrappedValue ?? []
    }
}

/// Вузол `drillList`: `open` — елемент, з якого почати (інакше список).
struct UiDrillList: Decodable, Hashable {
    var id: String
    var items: [UiDrillListItem]
    var open: String?

    private enum Keys: String, CodingKey { case id, items, open }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        items = ((try? c.decode([Lossy<UiDrillListItem>].self, forKey: .items)) ?? []).compactMap(\.value)
        open = try? c.decodeIfPresent(String.self, forKey: .open)
    }
}
