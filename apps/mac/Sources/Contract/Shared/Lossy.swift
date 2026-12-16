import Foundation

/// One element of an array that decodes on its own: a broken entry becomes nil instead of failing the whole array.
struct Lossy<T: Decodable>: Decodable {
    var value: T?
    init(from decoder: Decoder) throws { value = try? T(from: decoder) }
}

/// One node of a node array: a node that fails to decode becomes `.unknown(id)` (the renderer refetches or skips it),
/// and only a node without an id is dropped. One broken node never fails its page, section or tab.
struct LossyNode: Decodable {
    var node: UiNode?
    private enum IdKey: String, CodingKey { case id }
    init(from decoder: Decoder) throws {
        if let ok = try? UiNode(from: decoder) {
            node = ok
        } else {
            node = (try? decoder.container(keyedBy: IdKey.self).decode(String.self, forKey: .id)).map { UiNode.unknown(id: $0) }
        }
    }
}

/// `children` / tab nodes decoded node by node (`LossyNode`).
@propertyWrapper
struct LossyNodes: Decodable, Hashable {
    var wrappedValue: [UiNode]
    init(wrappedValue: [UiNode]) { self.wrappedValue = wrappedValue }
    init(from decoder: Decoder) throws {
        var c = try decoder.unkeyedContainer()
        var out: [UiNode] = []
        while !c.isAtEnd { if let node = try c.decode(LossyNode.self).node { out.append(node) } }
        wrappedValue = out
    }
}
