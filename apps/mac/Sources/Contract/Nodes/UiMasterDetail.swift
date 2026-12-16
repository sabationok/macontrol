import Foundation

/// Вузол `masterDetail`: рядки з полями для фільтрів і JSON для панелі деталей. Фільтри, пауза, очищення й вибір —
/// стан перегляду клієнта; підписи — від сервера.
struct UiMasterDetail: Decodable, Hashable {
    struct Item: Decodable, Hashable, Identifiable {
        var id: String
        var label: String
        var hint: String?
        var value: String?
        var tone: UiTone?
        var chip: String?
        var data: [String: String]?
        var detail: JSONValue?
    }
    struct Filter: Decodable, Hashable { var key: String; var label: String; var options: [UiOption] }
    struct Labels: Decodable, Hashable {
        var pause = "Пауза"
        var resume = "Продовжити"
        var clear = "Очистити"
        static let standard = Labels()

        private enum Keys: String, CodingKey { case pause, resume, clear }
        init() {}
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: Keys.self)
            pause = ((try? c.decodeIfPresent(String.self, forKey: .pause)) ?? nil) ?? pause
            resume = ((try? c.decodeIfPresent(String.self, forKey: .resume)) ?? nil) ?? resume
            clear = ((try? c.decodeIfPresent(String.self, forKey: .clear)) ?? nil) ?? clear
        }
    }
    var id: String
    var items: [Item]
    var filters: [Filter]
    var labels: Labels
    var empty: String?
    var detailEmpty: String?

    private enum Keys: String, CodingKey { case id, items, filters, labels, empty, detailEmpty }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        // A list bound to a path that is not there yet is drawn empty; a broken row is skipped, not the page.
        items = ((try? c.decodeIfPresent([Lossy<Item>].self, forKey: .items)) ?? nil)?.compactMap(\.value) ?? []
        filters = (try? c.decodeIfPresent([Filter].self, forKey: .filters)) ?? nil ?? []
        labels = ((try? c.decodeIfPresent(Labels.self, forKey: .labels)) ?? nil) ?? .standard
        empty = try c.decodeIfPresent(String.self, forKey: .empty)
        detailEmpty = try c.decodeIfPresent(String.self, forKey: .detailEmpty)
    }
}
