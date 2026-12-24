import Foundation

/// `UiSettingChange`: одна зміна налаштування, що йде на сервер.
struct UiSettingChange: Encodable, Hashable {
    let module: String
    let key: String
    let value: UiScalar
    let target: UiSettingTarget?
    let power: UiSettingPower?

    init(_ ref: UiSettingRef, _ value: UiScalar) {
        module = ref.module
        key = ref.key
        self.value = value
        target = ref.target
        power = ref.power
    }

    init(module: String, key: String, value: UiScalar, target: UiSettingTarget?, power: UiSettingPower?) {
        self.module = module
        self.key = key
        self.value = value
        self.target = target
        self.power = power
    }
}
