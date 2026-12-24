struct UiDataSpec: Decodable, Hashable {
    let source: String
    let query: [String: JSONValue]?
    let inherit: Bool?

    init?(node: [String: JSONValue]) {
        guard node["type"] != .string("item"), node["type"] != .string("drillItem"),
              case .object(let data)? = node["data"], case .string(let source)? = data["source"] else { return nil }
        self.source = source
        if case .object(let query)? = data["query"] { self.query = query } else { query = nil }
        if case .bool(let inherit)? = data["inherit"] { self.inherit = inherit } else { inherit = nil }
    }
}
