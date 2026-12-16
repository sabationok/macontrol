import Foundation

// Дзеркало нових вузлів contracts/src/ui.ts: дії з меню, картка елемента, сповіщення.
// Усі нові поля необов'язкові, щоб старіший агент не ламав декодування.

/// Колір дії: default — сіра, accent — синя, warn — помаранчева, danger — червона.
/// Невідоме значення стає `default`, а не помилкою всього дерева.
enum UiActionVariant: String, Decodable, Hashable {
    case `default`, accent, warn, danger

    init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = UiActionVariant(rawValue: raw) ?? .default
    }
}
