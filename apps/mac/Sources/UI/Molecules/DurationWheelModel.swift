// TEMP umbra shim — target: Umbra/Molecules/DurationWheel
import Foundation

/// Draft of a length in minutes on the hours / minutes wheels, port of web `DurationWheelModal`.
struct DurationWheelModel {
    let min, max, step: Int
    private(set) var hour: Int
    private(set) var minute: Int

    init(value: Int?, min: Int, max: Int, step: Int) {
        self.min = min
        self.max = max
        self.step = step
        let start = Swift.min(max, Swift.max(min, value ?? 60))
        hour = start / 60
        minute = start % 60 / step * step
    }

    var hourCount: Int { max / 60 + 1 }
    var minuteCount: Int { 60 / step }
    var total: Int { hour * 60 + minute }
    var isValid: Bool { total >= min && total <= max }

    mutating func pickHour(_ next: Int) { hour = next }
    mutating func pickMinute(_ next: Int) { minute = next }

    /// «2 год 35 хв», «3 год», «45 хв».
    static func label(_ minutes: Int) -> String {
        let h = minutes / 60, m = minutes % 60
        if h == 0 { return "\(m) хв" }
        return m == 0 ? "\(h) год" : "\(h) год \(m) хв"
    }
}
