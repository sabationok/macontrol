import Foundation

/// What «Старт» would run: a length, or an end on the clock (`{seconds}` / `{clock: "HH:MM"}` on the wire).
enum SessionPlan: Decodable, Hashable {
    case seconds(Double)
    case clock(String)

    private enum Key: String, CodingKey { case seconds, clock }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Key.self)
        if let seconds = try c.decodeIfPresent(Double.self, forKey: .seconds) { self = .seconds(seconds) }
        else { self = .clock(try c.decode(String.self, forKey: .clock)) }
    }

    /// The end from `now`, as `sessionPlanEnd` in the contract: a clock end is the next «HH:MM» at least a minute away.
    func end(from now: Date) -> Date {
        switch self {
        case .seconds(let seconds):
            return now.addingTimeInterval(seconds)
        case .clock(let clock):
            let parts = clock.split(separator: ":").compactMap { Int($0) }
            guard parts.count == 2,
                  var end = Calendar.current.date(bySettingHour: parts[0], minute: parts[1], second: 0, of: now) else { return now }
            if end.timeIntervalSince(now) < 60 { end = Calendar.current.date(byAdding: .day, value: 1, to: end) ?? end }
            return end
        }
    }
}
