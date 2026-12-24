import Foundation

/// Пункт дії. Сервер віддає вже розв'язаний за станом список: клієнт нічого не перевіряє.
struct UiMenuItem: Decodable, Hashable, Identifiable {
    var id: String
    var label: String
    var icon: UiIcon?
    var variant: UiActionVariant
    var action: UiAction
    var confirm: UiConfirm?
    var form: UiForm?
    /// Захист власника: `"touchId"` — Touch ID перед формою (`RunAction`). Nil — звичайна дія.
    var auth: String?
    /// На Mac пункт зі scope mac активний; поле потрібне лише web.
    var scope: String?
    var hint: String?
    var disabled: Bool?
}
