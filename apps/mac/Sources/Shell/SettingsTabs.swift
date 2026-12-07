import SwiftUI

/// Port of `web/src/shell/settings-tabs.tsx`: the client's own tabs on the server page «Налаштування», used only while
/// that page has no server tabs. «Загальні» is the server's sections; «Вигляд» is what this client keeps itself (theme,
/// timer). The web's «Прев'ю» tab exists only on the preview stage, so the Mac app has none. Labels are the client's
/// (agreed exception, `docs/sdui.md` §4).
enum SettingsTab: String, CaseIterable {
    case general, appearance

    static let pageId = "settings"

    var title: String {
        switch self {
        case .general: "Загальні"
        case .appearance: "Вигляд"
        }
    }
}
