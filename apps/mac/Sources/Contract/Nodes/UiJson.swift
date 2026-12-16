import Foundation

/// Вузол `json`: значення або джерело — власна копія клієнта (`state`, `index`, `pages`) чи увесь зміст застосунку
/// (`app`: навігація і сторінки з усіма вузлами). `views` і `levels` — що показати в перемикачах; який вид і рівень
/// увімкнено, вирішує клієнт.
struct UiJson: Decodable, Hashable {
    enum Source: String, Decodable { case state, index, pages, app }
    struct Choice: Decodable, Hashable { var id: String; var label: String }
    struct Views: Decodable, Hashable { var items: [Choice]; var start: String? }
    struct Levels: Decodable, Hashable { var items: [Choice]; var start: String?; var progress: String }
    var id: String
    var value: JSONValue?
    var source: Source?
    var empty: String?
    var views: Views?
    var levels: Levels?

    private enum Keys: String, CodingKey { case id, value, source, empty, views, levels }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        value = try? c.decodeIfPresent(JSONValue.self, forKey: .value)
        // A source this client does not know shows no copy (and the empty text), not a failed node.
        source = ((try? c.decodeIfPresent(String.self, forKey: .source)) ?? nil).flatMap(Source.init(rawValue:))
        empty = try? c.decodeIfPresent(String.self, forKey: .empty)
        views = try? c.decodeIfPresent(Views.self, forKey: .views)
        levels = try? c.decodeIfPresent(Levels.self, forKey: .levels)
    }
}
