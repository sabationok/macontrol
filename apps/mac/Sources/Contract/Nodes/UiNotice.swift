import Foundation

/// Сповіщення в сторінці. Чи показувати — вирішує сервер; хрестик лише шле `dismiss`.
struct UiNotice: Decodable, Hashable {
    /// A variant this client does not know is `info`.
    enum Variant: String, Decodable {
        case info, warn, error
        init(from decoder: Decoder) throws {
            let raw = try decoder.singleValueContainer().decode(String.self)
            self = Variant(rawValue: raw) ?? .info
        }
    }

    var id: String
    var variant: Variant
    var icon: UiIcon?
    var title: String?
    var text: String
    /// У `Form` прилипання не працює: на Mac сповіщення завжди в потоці.
    var sticky: String?
    var dismiss: UiAction?
    /// One-time notice id with a version (`proximity.bluetooth@1`): once `notices.dismissed.<once>` is true in the
    /// state, `renderNodes` drops the notice.
    var once: String?
}
