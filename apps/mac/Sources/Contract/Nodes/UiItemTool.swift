import Foundation

/// Іконка-посилання рядка: `href` відкривається в браузері, на сервер нічого не йде.
struct UiItemTool: Decodable, Hashable, Identifiable {
    var id: String
    var label: String
    var icon: UiIcon
    var href: String?

    /// `href` як `http(s)` URL з хостом, інакше nil.
    var link: URL? {
        guard let href, let url = URL(string: href), let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https", url.host?.isEmpty == false else { return nil }
        return url
    }
}
