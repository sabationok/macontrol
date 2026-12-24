import Foundation

/// Вкладка вузла `tabs`: назва і її рядки.
struct UiTab: Decodable, Hashable, Identifiable {
    var id: String
    var label: String
    @LossyNodes var children: [UiNode]
}
