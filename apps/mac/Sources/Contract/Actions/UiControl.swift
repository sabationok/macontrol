import Foundation

struct UiCustomNumber: Decodable, Hashable {
    let min, max: Double
    let unit, label, title, field: String
}

/// Керувальний елемент праворуч у рядку.
enum UiControl: Decodable, Hashable {
    /// Перемикач: з `setting` пише налаштування, без нього викликає `on` / `off`.
    case toggle(value: Bool, disabled: Bool, setting: UiSettingRef?, on: UiAction?, off: UiAction?)
    /// Вибір: з `setting` пише налаштування, без нього викликає `action` з `value` = вибране.
    case select(value: String, options: [UiOption], custom: UiCustomNumber?, disabled: Bool, setting: UiSettingRef?, action: UiAction?, menu: Bool)
    /// Повзунок: відпущений, викликає `action` з `value` = число.
    case slider(value: Double, min: Double, max: Double, step: Double?, disabled: Bool, action: UiAction)
    case choice(options: [UiChoiceOption], disabled: Bool, hint: String?)
    case button(UiButton)
    /// Вид від новішого сервера (або зіпсований): рядок малюється з назвою, без елемента.
    case unsupported

    /// The setting the control writes, if any.
    var setting: UiSettingRef? {
        switch self {
        case .toggle(_, _, let setting, _, _), .select(_, _, _, _, let setting, _, _): setting
        default: nil
        }
    }

    private enum Keys: String, CodingKey { case type, hint, value, disabled, setting, on, off, options, custom, button, action, min, max, step, presentation }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        let disabled = try c.decodeIfPresent(Bool.self, forKey: .disabled) ?? false
        switch try c.decode(String.self, forKey: .type) {
        case "switch":
            self = .toggle(
                value: try c.decodeIfPresent(Bool.self, forKey: .value) ?? false, disabled: disabled,
                setting: try c.decodeIfPresent(UiSettingRef.self, forKey: .setting),
                on: try c.decodeIfPresent(UiAction.self, forKey: .on),
                off: try c.decodeIfPresent(UiAction.self, forKey: .off))
        case "select":
            self = .select(
                value: try c.decodeIfPresent(String.self, forKey: .value) ?? "",
                options: try c.decode([UiOption].self, forKey: .options),
                custom: try c.decodeIfPresent(UiCustomNumber.self, forKey: .custom), disabled: disabled,
                setting: try c.decodeIfPresent(UiSettingRef.self, forKey: .setting),
                action: try c.decodeIfPresent(UiAction.self, forKey: .action),
                menu: try c.decodeIfPresent(String.self, forKey: .presentation) == "menu")
        case "choice":
            guard let options = try? c.decode([UiChoiceOption].self, forKey: .options) else {
                self = .unsupported
                return
            }
            self = .choice(options: options, disabled: disabled, hint: try? c.decode(String.self, forKey: .hint))
        case "slider":
            self = .slider(
                value: try c.decode(Double.self, forKey: .value),
                min: try c.decode(Double.self, forKey: .min), max: try c.decode(Double.self, forKey: .max),
                step: try c.decodeIfPresent(Double.self, forKey: .step), disabled: disabled,
                action: try c.decode(UiAction.self, forKey: .action))
        case "button":
            self = .button(try c.decode(UiButton.self, forKey: .button))
        default:
            self = .unsupported
        }
    }
}
