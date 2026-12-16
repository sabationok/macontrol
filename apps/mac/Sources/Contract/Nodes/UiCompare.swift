import Foundation

/// Comparison with the previous period of the same size.
struct UiCompare: Decodable, Hashable {
    enum GoodWhen: String, Decodable { case up, down }
    var previous: String
    var deltaPct: Double?
    var goodWhen: GoodWhen?
}
