import Foundation

/// Форма дії: одне поле — інлайн у картці, два і більше — аркуш (sheet).
struct UiForm: Decodable, Hashable {
    var title: String?
    var fields: [UiFormField]
    var submit: String?
    /// Під заголовком дрібно (адреса точки входу).
    var subtitle: String?
    /// Шлях у AppState, звідки сервер/клієнт бере `subtitle` (`AppStateJSON` розв'язує його в пропах).
    var subtitleBind: String?
    /// Синій значок біля заголовка («нове»).
    var badge: String?
}
