import Foundation

struct UiAction: Codable, Hashable {
    var module: String
    var name: String
    var params: [String: UiScalar]?
}

extension UiAction {
    /// Та сама дія зі значеннями полів форми в params.
    func with(fields: [String: String]) -> UiAction {
        var copy = self
        copy.params = (params ?? [:]).merging(fields.mapValues { UiScalar.string($0) }) { _, new in new }
        return copy
    }
}
