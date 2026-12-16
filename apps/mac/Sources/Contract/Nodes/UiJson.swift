import Foundation

/// Вузол `json`: значення або джерело — власна копія клієнта (`state`, `index`, `pages`).
struct UiJson: Decodable, Hashable {
    enum Source: String, Decodable { case state, index, pages }
    var id: String
    var value: JSONValue?
    var source: Source?
    var empty: String?

    private enum Keys: String, CodingKey { case id, value, source, empty }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        value = try? c.decodeIfPresent(JSONValue.self, forKey: .value)
        // A source this client does not know shows no copy (and the empty text), not a failed node.
        source = ((try? c.decodeIfPresent(String.self, forKey: .source)) ?? nil).flatMap(Source.init(rawValue:))
        empty = try? c.decodeIfPresent(String.self, forKey: .empty)
    }
}
