import Foundation

/// Port of the pure functions of `contracts/src/state.ts`: the app keeps its AppState copy as raw JSON (the server
/// owns the shape), applies `state.patch` ops by path and resolves `show` / `bind` of a row before the row is decoded
/// into a render node. Same rules as the web: no path → visible / static value.
enum AppStateJSON {
    static let forbidden: Set<String> = ["__proto__", "prototype", "constructor"]

    /// The value at a dotted path; nil when the path breaks.
    static func read(_ state: JSONValue?, _ path: String) -> JSONValue? {
        var node = state
        for key in path.split(separator: ".", omittingEmptySubsequences: false) {
            guard !forbidden.contains(String(key)), case .object(let object)? = node, let next = object[String(key)] else { return nil }
            node = next
        }
        return node
    }

    /// `readShowPath`: like `read`, but a null on the way is the value null, not a broken path (no session:
    /// `awake.session.phase` with `awake.session` = null reads as null, so phase nodes hide without a session).
    static func readShow(_ state: JSONValue?, _ path: String) -> JSONValue? {
        var node = state
        for key in path.split(separator: ".", omittingEmptySubsequences: false) {
            if case .null? = node { return .null }
            guard !forbidden.contains(String(key)), case .object(let object)? = node, let next = object[String(key)] else { return nil }
            node = next
        }
        return node
    }
}
