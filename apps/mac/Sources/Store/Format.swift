import Foundation

/* ---------- time ---------- */

/// `remaining`: H:MM:SS until `until`, nil when it has passed.
func remaining(_ until: Date?, _ now: Date) -> String? {
    guard let until else { return nil }
    return clock(Int(until.timeIntervalSince(now)))
}

/// H:MM:SS of a positive number of seconds, nil otherwise.
func clock(_ seconds: Int) -> String? {
    guard seconds > 0 else { return nil }
    return String(format: "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60)
}

/* ---------- chart ---------- */

private let ukLocale = Locale(identifier: "uk_UA")
private func dateFormatter(_ template: String) -> DateFormatter {
    let f = DateFormatter()
    f.locale = ukLocale
    f.setLocalizedDateFormatFromTemplate(template)
    return f
}
private let timeFormat = dateFormatter("HH:mm")
private let monthFormat = dateFormatter("LLL")
private let dayFormat = dateFormatter("d MMM")

func formatValue(_ value: Double, _ format: UiChart.Format?) -> String {
    switch format {
    case .duration:
        let h = Int(value / 3600), m = Int((value.truncatingRemainder(dividingBy: 3600) / 60).rounded())
        return h > 0 ? "\(h) год \(m) хв" : "\(m) хв"
    case .bytes: return value > 1e6 ? String(format: "%.1f МБ", value / 1e6) : "\(Int((value / 1e3).rounded())) КБ"
    case .percent: return "\(Int(value.rounded()))%"
    case .number: return String(format: "%.1f", value)
    case .count, nil: return "\(Int(value.rounded()))"
    }
}

func formatBucket(_ date: Date, _ unit: UiChart.Unit) -> String {
    switch unit {
    case .minute, .hour: timeFormat.string(from: date)
    case .month: monthFormat.string(from: date)
    case .day, .week: dayFormat.string(from: date)
    }
}
