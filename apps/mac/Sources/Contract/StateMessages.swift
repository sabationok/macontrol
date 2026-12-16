import Foundation

/// One `set` op of `state.patch`.
struct StatePatchOp: Decodable, Hashable {
    var path: String
    var value: JSONValue

    private enum Keys: String, CodingKey { case path, value }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        path = try c.decode(String.self, forKey: .path)
        // `"value": null` is a value (the session ended), not a missing key.
        value = try c.decodeIfPresent(JSONValue.self, forKey: .value) ?? .null
    }
}

/// `StateFull` / `StatePatch` on the socket (`{"type":"state.full","data":{rev,state,serverTime}}`). `serverTime`: the
/// server's clock in unix ms at sending (`ServerClock`).
struct StateFullMessage: Decodable { var rev: Int; var state: JSONValue; var serverTime: Double? }
struct StatePatchMessage: Decodable { var rev: Int; var ops: [StatePatchOp]; var serverTime: Double? }

/// `UiNotify`: a toast the server decided on (session restarted, stopped).
struct UiNotify: Decodable, Hashable {
    enum Kind: String, Decodable { case info, success, warning, error }
    var kind: Kind
    var title: String
    var detail: String?

    private enum Keys: String, CodingKey { case kind, title, detail }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        // A new kind from a newer server is drawn as info, not dropped.
        kind = (try? c.decode(Kind.self, forKey: .kind)) ?? .info
        title = try c.decode(String.self, forKey: .title)
        detail = try c.decodeIfPresent(String.self, forKey: .detail)
    }
}
