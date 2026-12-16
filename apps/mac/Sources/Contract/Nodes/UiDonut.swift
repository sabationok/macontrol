import Foundation

/// Частка вузла `donut`. `open` — сторінка, куди веде рядок легенди; невідомий тон — сірий.
struct UiDonutSlice: Decodable, Hashable, Identifiable {
    var id: String
    var label: String
    var value: Double
    var valueLabel: String
    var tone: UiTone
    var open: String?
    var hint: String?

    private enum Keys: String, CodingKey { case id, label, value, valueLabel, tone, open, hint }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        label = try c.decode(String.self, forKey: .label)
        value = try c.decode(Double.self, forKey: .value)
        valueLabel = try c.decode(String.self, forKey: .valueLabel)
        tone = (try? c.decodeIfPresent(UiTone.self, forKey: .tone)) ?? .gray
        open = try? c.decodeIfPresent(String.self, forKey: .open)
        hint = try? c.decodeIfPresent(String.self, forKey: .hint)
    }
}

/// Вузол `donut`: кільце з часток, текст у центрі, легенда; `total` більший за суму дає рядок «решта».
struct UiDonut: Decodable, Hashable {
    var id: String
    var slices: [UiDonutSlice]
    var total: Double?
    var center: String?
    var caption: String?
    var restLabel: String?
    var restValueLabel: String?

    private enum Keys: String, CodingKey { case id, slices, total, center, caption, restLabel, restValueLabel }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        slices = ((try? c.decode([Lossy<UiDonutSlice>].self, forKey: .slices)) ?? []).compactMap(\.value)
        total = try? c.decodeIfPresent(Double.self, forKey: .total)
        center = try? c.decodeIfPresent(String.self, forKey: .center)
        caption = try? c.decodeIfPresent(String.self, forKey: .caption)
        restLabel = try? c.decodeIfPresent(String.self, forKey: .restLabel)
        restValueLabel = try? c.decodeIfPresent(String.self, forKey: .restValueLabel)
    }
}
