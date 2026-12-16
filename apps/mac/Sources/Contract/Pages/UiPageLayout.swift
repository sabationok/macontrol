import Foundation

/// Сторінка на дроті: рядки за `id` з `children` і `parentId`, `rev` — хеш змісту. `node` рядка тримаємо сирим JSON,
/// поки сторінку не треба малювати.
struct UiPageLayout: Decodable, Hashable {
    struct Row: Decodable, Hashable {
        var id: String
        var parentId: String?
        var children: [String]
        var node: JSONValue
    }
    var id: String
    var rev: String
    var root: String
    var nodes: [String: Row]
}
