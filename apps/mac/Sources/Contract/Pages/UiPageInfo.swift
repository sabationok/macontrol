import Foundation

/// Сторінка в індексі роутів: без вузлів, вони приходять окремо (`layout.get` → `UiPageLayout`).
struct UiPageInfo: Decodable, Hashable, Identifiable {
    enum Group: String, Decodable { case modules, system, debug }
    /// `UiScope`: who may see and use the page. `local` — the web shows it only on the local network.
    enum Scope: String, Decodable { case all, local, mac, web }
    var id: String
    var module: String
    var title: String
    var icon: UiIcon
    var group: Group
    var scope: Scope?
    /// Вікно, якому належить сторінка: у бічному меню її немає, навігацію вікна аппка будує з індексу.
    var window: String?
    /// Батьківська сторінка: у навігації вікна, а для системної сторінки без вікна — у меню (дочірня — вкладка батька).
    var parent: String?
    /// Назва сторінки як вкладки свого рівня, коли інша, ніж `title` («Налаштування» → «Загальні»).
    var tab: String?
    var status: UiStatusBadge?
    var muted: Bool?
    /// Детальна сторінка (програма в «Памʼяті»): ні в меню, ні у вкладках; відкривається з `open`, у крихтах — після `parent`.
    var detail: Bool?
    /// Шаблон сторінки запису: імена параметрів роуту по порядку (`<id>/<p1>/<p2>`, `Route.parse`).
    var params: [String]?
    /// Пропи сторінки зі стейту (`{props: {title: path}}`), шлях може мати `{ключ}` параметрів.
    var bind: JSONValue?
}
