// TEMP umbra shim — target: Umbra/Molecules/TimeField
import Foundation

/// Draft and keyboard behaviour from web ui-shim/time-keys.ts.
struct TimeFieldModel {
    enum Segment { case hour, minute }
    private(set) var hour: Int
    private(set) var minute: Int
    private(set) var segment: Segment = .hour
    private var firstDigit: Int?

    init(now: Date = .now) {
        hour = Calendar.current.component(.hour, from: now)
        minute = Calendar.current.component(.minute, from: now)
    }

    init?(_ value: String) {
        let parts = value.split(separator: ":", omittingEmptySubsequences: false)
        guard parts.count == 2, (1...2).contains(parts[0].count), parts[1].count == 2,
              parts.allSatisfy({ $0.utf8.allSatisfy { (48...57).contains($0) } }),
              let h = Int(parts[0]), h < 24, let m = Int(parts[1]), m < 60 else { return nil }
        hour = h
        minute = m
    }

    static func two(_ n: Int) -> String { String(format: "%02d", n) }
    var value: String { Self.two(hour) + ":" + Self.two(minute) }
    var caption: String { timeCaption(hour: hour, minute: minute, now: .now) }

    mutating func pick(_ part: Segment, _ number: Int? = nil) {
        segment = part
        firstDigit = nil
        guard let number else { return }
        if part == .hour { hour = number } else { minute = number }
    }

    static func wheelValue(_ value: Int, count: Int, steps: Int) -> Int {
        (value + steps % count + count) % count
    }

    struct WheelDelta {
        private var remainder = 0.0
        private var last: TimeInterval = 0

        mutating func consume(_ delta: Double, precise: Bool, at time: TimeInterval) -> Int {
            defer { last = time }
            if !precise || time - last > 0.180 || remainder * delta < 0 { remainder = 0 }
            let total = remainder + delta
            if precise {
                let threshold = 48.0
                remainder = abs(total) >= 2 * threshold ? 0 : total.truncatingRemainder(dividingBy: threshold)
                if abs(total) < threshold { return 0 }
            }
            return total == 0 ? 0 : (total > 0 ? 1 : -1)
        }
    }

    mutating func step(_ delta: Int) {
        if segment == .hour { pick(.hour, Self.wheelValue(hour, count: 24, steps: delta)) }
        else { pick(.minute, Self.wheelValue(minute, count: 60, steps: delta)) }
    }

    mutating func typeDigit(_ digit: Int) {
        let first = firstDigit == nil
        let n = (firstDigit ?? 0) * 10 + digit
        if segment == .hour {
            pick(.hour, min(23, n))
            if first && digit <= 2 { firstDigit = digit } else { pick(.minute) }
        } else {
            pick(.minute, min(59, n))
            if first && digit <= 5 { firstDigit = digit }
        }
    }
}
