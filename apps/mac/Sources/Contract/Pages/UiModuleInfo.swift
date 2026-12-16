import Foundation

struct UiModuleInfo: Decodable, Hashable, Identifiable {
    var id: String
    var title: String
    var icon: UiIcon
    /// Системні дозволи, які модуль просить (`MacPermission`). Невідомі Mac-аппці імена він ігнорує.
    var permissions: [String]?
    /// Модуль вимкнений: пункт меню сірий, не розгортається і не відкривається. Текст — чому.
    var disabled: String?
    /// Модуль-провайдер, під яким сторінки цього модуля стоять у меню (Групи → Telegram).
    var parent: String?
}
