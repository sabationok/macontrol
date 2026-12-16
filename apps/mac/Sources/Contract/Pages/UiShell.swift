import Foundation

/// Індекс роутів: меню, крихти, заголовки. `rev` міняється разом зі змістом.
struct UiShell: Decodable, Hashable {
    /// Чи Mac онлайн і його назва — у стейті (`mac.online`, `mac.host`).
    struct App: Decodable, Hashable {
        var title: String
    }
    var rev: String
    var modules: [UiModuleInfo]
    var app: App
    var pages: [UiPageInfo]

    private enum Keys: String, CodingKey { case rev, modules, app, pages }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        rev = try c.decode(String.self, forKey: .rev)
        app = try c.decode(App.self, forKey: .app)
        // A module or a page of a kind this client does not know (a new group or scope) is skipped, not the whole shell.
        modules = try c.decode([Lossy<UiModuleInfo>].self, forKey: .modules).compactMap(\.value)
        pages = try c.decode([Lossy<UiPageInfo>].self, forKey: .pages).compactMap(\.value)
    }
}
