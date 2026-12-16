import Foundation

extension AppStateJSON {
    /// `applyStatePatch`: `set` by path, missing intermediate objects are created; a forbidden key drops the patch.
    static func apply(_ state: JSONValue, _ ops: [StatePatchOp]) -> JSONValue? {
        var next = state
        for op in ops {
            let keys = op.path.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
            if keys.contains(where: forbidden.contains) { return nil }
            next = set(next, keys[...], op.value)
        }
        return next
    }

    private static func set(_ node: JSONValue, _ keys: ArraySlice<String>, _ value: JSONValue) -> JSONValue {
        guard let key = keys.first else { return value }
        var object: [String: JSONValue] = if case .object(let o) = node { o } else { [:] }
        object[key] = set(object[key] ?? .null, keys.dropFirst(), value)
        return .object(object)
    }
}
