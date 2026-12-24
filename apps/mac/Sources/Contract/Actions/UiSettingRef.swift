import Foundation

struct UiSettingRef: Codable, Hashable {
    var module: String
    var key: String
    /// `UiSettingChange.target`; невідоме значення від новішого сервера — як без нього.
    var target: UiSettingTarget?
    /// `UiSettingChange.power`; невідоме значення — як без нього.
    var power: UiSettingPower?

    init(module: String, key: String, target: UiSettingTarget? = nil, power: UiSettingPower? = nil) {
        self.module = module
        self.key = key
        self.target = target
        self.power = power
    }

    private enum Keys: String, CodingKey { case module, key, target, power }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        module = try c.decode(String.self, forKey: .module)
        key = try c.decode(String.self, forKey: .key)
        target = (try? c.decodeIfPresent(String.self, forKey: .target)).flatMap(UiSettingTarget.init(rawValue:))
        power = (try? c.decodeIfPresent(String.self, forKey: .power)).flatMap(UiSettingPower.init(rawValue:))
    }
}
