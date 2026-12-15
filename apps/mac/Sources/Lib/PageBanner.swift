struct PageBanner: Identifiable {
    let id: String
    let text: String
    let tone: Tone
    let symbol: String

    static func forPage(_ page: String, in state: JSONValue?) -> [PageBanner] {
        guard case .array(let banners)? = AppStateJSON.read(state, "server.banners") else { return [] }
        return banners.compactMap { banner in
            guard case .object(let fields) = banner,
                  case .string(page)? = fields["page"],
                  case .string(let id)? = fields["id"],
                  case .string(let text)? = fields["text"],
                  case .string(let variant)? = fields["tone"] else { return nil }
            let tone: Tone = switch variant {
            case "warn": .yellow
            case "accent": .accent
            default: .gray
            }
            let symbol: String
            if case .string(let icon)? = AppStateJSON.read(banner, "icon.symbol") {
                symbol = icon
            } else {
                symbol = tone == .yellow ? "exclamationmark.triangle" : "info.circle"
            }
            return PageBanner(id: id, text: text, tone: tone, symbol: symbol)
        }
    }
}
