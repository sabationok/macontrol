import Foundation

/// Кнопка: шле `action`, відкриває посилання `href` (`UiLinkButton`), сторінку `window` окремим вікном або сторінку застосунку за маршрутом `open`.
struct UiButton: Codable, Hashable, Identifiable {
    enum Variant: String, Codable { case filled, plain, destructive }
    var id: String
    var label: String
    var action: UiAction?
    /// Посилання від сервера; аппка відкриває лише `http` / `https` (`link`).
    var href: String?
    /// Вікно зі сторінок індексу (`UiPageInfo.window`): аппка відкриває його і нічого не шле.
    var window: UiWindowRef?
    /// Route of an app page (`UiItems.open`): the client opens it and sends nothing; only when this client has the page.
    var open: String?
    var variant: Variant?
    var disabled: Bool?
    var confirm: String?
    /// «Старт» / «Продовжити»: шле разом із дією чернетку сесії свого модуля (`SessionDraft`, `UiEvent.value`).
    var draft: Bool?

    /// `href` як URL, коли це абсолютна `http(s)` адреса з хостом (як `isLinkHref` контракту), інакше nil.
    var link: URL? {
        guard let href, let url = URL(string: href), let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https", url.host?.isEmpty == false else { return nil }
        return url
    }
}
