import Foundation

/// Поле форми дії; значення йде в `action.params[name]`.
struct UiFormField: Decodable, Hashable, Identifiable {
    var name: String
    var label: String
    /// text | password | url | number | select | duration | action | time; невідомий вид малюється як text.
    var kind: String
    var value: String?
    var confirmLabel: String?
    var placeholder: String?
    var hint: String?
    var required: Bool?
    var minLength: Int?
    /// Ім'я поля, з яким значення має збігтися («Повторіть пароль»).
    var sameAs: String?
    var options: [UiOption]?
    /// Лише для `number`: межі, крок і одиниця праворуч від поля.
    var min: Double?
    var max: Double?
    var step: Double?
    var wholeNumbersOnly: Bool?
    var unit: String?
    /// Заголовок секції форми: поля з однаковим `section` ідуть підряд під одним заголовком.
    var section: String?
    /// `UiShow` над контекстом виклику (`ctx.<поле>` = `action.params`); не збігається — поле приховане і не йде далі.
    var show: JSONValue?
    /// Пояснення під полем.
    var note: String?
    /// `duration`: одиниці, межі (хв) і підпис «вимкнено» (значення '0').
    var duration: UiDurationSpec?
    /// Текст помилки `duration` поза межами («до 90 днів»); стоячою приміткою не показується.
    var limitLabel: String?
    /// `action`: рядок форми з кнопкою, яка шле свою дію одразу.
    var action: UiMenuItem?

    var id: String { name }
}
