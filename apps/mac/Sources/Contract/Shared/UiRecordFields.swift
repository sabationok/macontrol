import Foundation

/// Поля запису за шляхом (`title`, `data.total`) для сортування, груп і пошуку списків.
protocol UiRecordFields {
    var data: [String: JSONValue]? { get }
    /// Власне поле запису, не з `data`.
    func field(_ name: String) -> JSONValue?
}

extension UiRecordFields {
    /// `readStatePath` від запису: `data.<ключ>` — з `data`, інакше власне поле; nil — немає або null.
    func value(at path: String) -> JSONValue? {
        let keys = path.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        guard let first = keys.first else { return nil }
        var node: JSONValue?
        if first == "data" {
            node = data.map(JSONValue.object)
        } else {
            node = field(first)
        }
        for key in keys.dropFirst() {
            guard case .object(let object)? = node else { return nil }
            node = object[key]
        }
        if case .null? = node { return nil }
        return node
    }

    /// `String(value ?? '')` вебу: рядок для груп і пошуку.
    func text(at path: String) -> String {
        switch value(at: path) {
        case .string(let s)?: s
        case .number(let n)?: n.rounded() == n && abs(n) < 1e15 ? String(Int(n)) : String(n)
        case .bool(let b)?: b ? "true" : "false"
        default: ""
        }
    }
}
