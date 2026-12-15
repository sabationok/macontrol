import Foundation

/// Port of `contracts/src/route.ts`: a page route is the page id and its template params joined by `/`
/// (`memory-app/<key>`); the client fills `{key}` in every row of the template page with the route's values.
struct UiRoute: Hashable {
    var pageId: String
    var params: [String: String]
}

enum Route {
    private static let forbidden: Set<String> = ["__proto__", "prototype", "constructor"]
    /// `encodeURIComponent`'s unreserved set.
    private static let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.!~*'()")

    /// `pageRoute`: the address of a template page with its params in the order of `names`.
    static func page(_ pageId: String, _ names: [String]?, _ params: [String: String]) -> String {
        guard let names, !names.isEmpty else { return pageId }
        let values = names.map { (params[$0] ?? "").addingPercentEncoding(withAllowedCharacters: unreserved) ?? "" }
        return ([pageId] + values).joined(separator: "/")
    }

    /// `parseRoute`: `names` are the page's `params` from the index; extra segments are dropped.
    static func parse(_ route: String, names namesOf: (String) -> [String]?) -> UiRoute {
        let parts = route.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
        let pageId = parts.first ?? ""
        var params: [String: String] = [:]
        for (index, name) in (namesOf(pageId) ?? []).enumerated() where index + 1 < parts.count {
            params[name] = parts[index + 1].removingPercentEncoding ?? parts[index + 1]
        }
        return UiRoute(pageId: pageId, params: params)
    }

    /// `fillParams`: `{key}` → the param's value; an unknown key stays as is.
    static func fill(_ text: String, _ params: [String: String]) -> String {
        guard text.contains("{") else { return text }
        var out = ""
        var rest = Substring(text)
        while let open = rest.firstIndex(of: "{") {
            out += rest[..<open]
            let after = rest[rest.index(after: open)...]
            guard let close = after.firstIndex(of: "}") else { out += rest[open...]; return out }
            let key = String(after[..<close])
            let isWord = !key.isEmpty && key.allSatisfy { $0.isLetter || $0.isNumber || $0 == "_" }
            if isWord, !forbidden.contains(key), let value = params[key] { out += value } else { out += rest[open...close] }
            rest = after[after.index(after: close)...]
        }
        return out + rest
    }

    /// `fillDeep`: every string in a JSON value, recursively; forbidden keys are dropped.
    static func fillDeep(_ value: JSONValue, _ params: [String: String]) -> JSONValue {
        switch value {
        case .string(let s): return .string(fill(s, params))
        case .array(let items): return .array(items.map { fillDeep($0, params) })
        case .object(let object):
            var out: [String: JSONValue] = [:]
            for (key, item) in object where !forbidden.contains(key) { out[key] = fillDeep(item, params) }
            return .object(out)
        default: return value
        }
    }
}

extension UiPageLayout {
    /// `instantiatePage`: the template for one record. Without params — the same page.
    func instantiated(_ params: [String: String]) -> UiPageLayout {
        guard !params.isEmpty else { return self }
        var next = self
        next.nodes = nodes.mapValues { row in
            var row = row
            row.node = Route.fillDeep(row.node, params)
            return row
        }
        return next
    }
}
