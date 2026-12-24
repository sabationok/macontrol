import Foundation

/// Поле тривалості. Невідома одиниця від новішого сервера пропускається.
struct UiDurationSpec: Decodable, Hashable {
    enum Unit: String, Hashable { case min, hour, day }
    var units: [Unit]
    var minMinutes: Double
    var maxMinutes: Double
    var off: String?

    private enum Keys: String, CodingKey { case units, minMinutes, maxMinutes, off }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        units = ((try? c.decode([String].self, forKey: .units)) ?? []).compactMap(Unit.init(rawValue:))
        minMinutes = (try? c.decode(Double.self, forKey: .minMinutes)) ?? 1
        maxMinutes = (try? c.decode(Double.self, forKey: .maxMinutes)) ?? Double.greatestFiniteMagnitude
        off = try? c.decodeIfPresent(String.self, forKey: .off)
    }
}
