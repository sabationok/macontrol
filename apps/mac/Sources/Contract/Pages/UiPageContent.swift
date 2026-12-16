import Foundation

/// Сторінка, готова до показу: `rev` з сервера і її вузли.
struct UiPageContent: Hashable {
    var id: String
    var rev: String
    var nodes: [UiNode]
}
