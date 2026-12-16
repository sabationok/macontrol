import Foundation

enum DataMessages {
    struct Value: Decodable {
        let source: String
        let rev: String
        let value: JSONValue
        let query: [String: JSONValue]?
    }

    struct NotModified: Decodable {
        let source: String
        let rev: String
        let query: [String: JSONValue]?
    }

    struct Stale: Decodable {
        let source: String
    }

    private struct Envelope<Payload: Encodable>: Encodable {
        let type: String
        let data: Payload
    }

    private struct Get: Encodable {
        let source: String
        let query: [String: JSONValue]?
        let ifRev: String?
    }

    private struct Sources: Encodable {
        let sources: [String]
    }

    static func get(_ request: DataRequest, ifRev: String?) -> Data? {
        let data = Get(source: request.source, query: request.query.isEmpty ? nil : request.query, ifRev: ifRev)
        return try? JSONEncoder().encode(Envelope(type: "data.get", data: data))
    }

    static func watch(_ sources: [String], subscribe: Bool) -> Data? {
        let type = subscribe ? "data.watch" : "data.unwatch"
        return try? JSONEncoder().encode(Envelope(type: type, data: Sources(sources: sources)))
    }
}
