import Foundation

/// Поле налаштування в рядку: текст, час або число. Значення бере зі стейту (`module` / `key`), шле `setting` на Enter / blur.
struct UiInput: Decodable, Hashable {
    enum Kind: String, Decodable { case text, number, time }
    var id: String
    var label: String
    var hint: String?
    var icon: UiIcon?
    var module: String
    var key: String
    var kind: Kind
    /// Зі стейту: рядок або число; клієнт показує текстом.
    var value: UiScalar?
    var confirmLabel: String?
    var placeholder: String?
    var min: Double?
    var max: Double?
    var step: Double?
    var unit: String?
    var disabled: Bool?

    var setting: UiSettingRef { UiSettingRef(module: module, key: key, target: nil) }

    private enum Keys: String, CodingKey { case id, label, hint, icon, module, key, kind, value, confirmLabel, placeholder, min, max, step, unit, disabled }

    /// Lenient where a newer server or an odd state could differ: an unknown `kind` is drawn as text, a value that is
    /// not a scalar as empty, so one node never blanks the page.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        label = try c.decode(String.self, forKey: .label)
        hint = try c.decodeIfPresent(String.self, forKey: .hint)
        icon = try c.decodeIfPresent(UiIcon.self, forKey: .icon)
        module = try c.decode(String.self, forKey: .module)
        key = try c.decode(String.self, forKey: .key)
        kind = (try? c.decodeIfPresent(String.self, forKey: .kind)).flatMap(Kind.init(rawValue:)) ?? .text
        value = (try? c.decodeIfPresent(UiScalar.self, forKey: .value)) ?? nil
        confirmLabel = try? c.decode(String.self, forKey: .confirmLabel)
        placeholder = try c.decodeIfPresent(String.self, forKey: .placeholder)
        min = try c.decodeIfPresent(Double.self, forKey: .min)
        max = try c.decodeIfPresent(Double.self, forKey: .max)
        step = try c.decodeIfPresent(Double.self, forKey: .step)
        unit = try c.decodeIfPresent(String.self, forKey: .unit)
        disabled = try c.decodeIfPresent(Bool.self, forKey: .disabled)
    }
}
