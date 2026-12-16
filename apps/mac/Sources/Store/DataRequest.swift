import Foundation

struct DataRequest: Hashable {
    let source: String
    let query: [String: JSONValue]

    var key: String {
        let pairs = query.keys.sorted().compactMap { name -> String? in
            guard let value = query[name] else { return nil }
            return "\(Self.escape(name))=\(Self.canonical(value))"
        }
        return "\(Self.escape(source))?\(pairs.joined(separator: "&"))"
    }

    init(source: String, query: [String: JSONValue]) {
        self.source = source
        self.query = Self.scalars(query)
    }

    init?(node: [String: JSONValue], filters: [String: JSONValue]) {
        guard let spec = UiDataSpec(node: node) else { return nil }
        let inherited = spec.inherit == false ? [:] : filters
        self.init(source: spec.source, query: inherited.merging(spec.query ?? [:]) { _, own in own })
    }

    static func childFilters(of node: [String: JSONValue], inheriting filters: [String: JSONValue]) -> [String: JSONValue] {
        guard node["type"] == .string("section") || node["type"] == .string("page"),
              case .object(let own)? = node["filter"] else { return filters }
        return filters.merging(scalars(own)) { _, nearest in nearest }
    }

    private static func scalars(_ query: [String: JSONValue]) -> [String: JSONValue] {
        query.filter { entry in
            switch entry.value {
            case .string, .bool: return true
            case .number(let value): return value.isFinite
            default: return false
            }
        }
    }

    private static func canonical(_ value: JSONValue) -> String {
        switch value {
        case .number(let number):
            if number == 0 { return "0" }
            let text = String(number)
            return text.hasSuffix(".0") ? String(text.dropLast(2)) : text
        case .bool(let flag):
            return String(flag)
        case .string(let text):
            // Зберігаємо тип параметра: рядок "1" має інший ключ, ніж число 1.
            if text == "true" || text == "false" || Double(text) != nil { return "~" + escape(text) }
            return escape(text)
        default:
            return "" // Після scalars лишаються тільки типи з контракту.
        }
    }

    private static let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._")

    private static func escape(_ text: String) -> String {
        text.addingPercentEncoding(withAllowedCharacters: unreserved) ?? text
    }
}
