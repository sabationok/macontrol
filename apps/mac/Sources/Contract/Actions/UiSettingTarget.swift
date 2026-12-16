import Foundation

/// Яке значення пише налаштування: `session` — перевизначення лише для сесії модуля, не значення за замовчуванням.
enum UiSettingTarget: String, Codable, Hashable {
    case session
}
