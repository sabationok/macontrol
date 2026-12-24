import Foundation

struct UiCondition: Decodable, Hashable {
    enum Scope: String { case state, draft }
    enum Op: String { case eq, neq, `in`, nin, truthy, falsy }
    let path: String
    let scope: Scope
    let op: Op?
    let value: JSONValue?

    private enum Keys: CodingKey { case path, scope, op, value }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        let key = try? c.decode(String.self, forKey: .path)
        path = key ?? ""
        scope = (try? c.decode(String.self, forKey: .scope)) == "draft" ? .draft : .state
        op = key == nil ? nil : (try? c.decode(String.self, forKey: .op)).flatMap(Op.init)
        // Explicit null and a missing operand are distinct.
        value = try? c.decode(JSONValue.self, forKey: .value)
    }
}
