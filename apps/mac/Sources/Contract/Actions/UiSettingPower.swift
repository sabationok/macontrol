import Foundation

/// Лише з `target: .session`: ключ визначення для поточного джерела живлення, сервер сам додає `Battery`.
enum UiSettingPower: String, Codable, Hashable {
    case current, ac, battery
}
