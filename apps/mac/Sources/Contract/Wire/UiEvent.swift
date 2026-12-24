import Foundation

/// Що рендерер повертає агенту.
enum UiEvent: Encodable {
    /// `value` — чернетка сесії з «Старт» / «Продовжити» (`UiButton.draft`): сервер пише її в сесію перед дією.
    case action(UiAction, value: [UiSettingChange] = [])
    /// `UiSettingChange`; `target: .session` — an override for the module's session, not the default.
    case setting(module: String, key: String, value: UiScalar, target: UiSettingTarget? = nil, power: UiSettingPower? = nil)

    /// The change for a setting reference: its module, key and target.
    static func setting(_ ref: UiSettingRef, _ value: UiScalar) -> UiEvent {
        .setting(module: ref.module, key: ref.key, value: value, target: ref.target, power: ref.power)
    }

    private enum Keys: String, CodingKey { case type, action, change, value }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        switch self {
        case .action(let action, let value):
            try c.encode("action", forKey: .type)
            try c.encode(action, forKey: .action)
            if !value.isEmpty { try c.encode(value, forKey: .value) }
        case .setting(let module, let key, let value, let target, let power):
            try c.encode("setting", forKey: .type)
            try c.encode(UiSettingChange(module: module, key: key, value: value, target: target, power: power), forKey: .change)
        }
    }
}
