// TEMP umbra shim — target: Umbra/Molecules/TimeField
import Foundation

// Web ui-shim/time-caption.ts. Only a preview of the unsaved wall time.
func timeCaption(hour: Int, minute: Int, now: Date, calendar: Calendar = .current) -> String {
    let delta = (hour - calendar.component(.hour, from: now)) * 60 + minute - calendar.component(.minute, from: now)
    let remaining = delta > 0 ? delta : delta + 24 * 60
    let (h, m) = remaining.quotientAndRemainder(dividingBy: 60)
    let span = [h > 0 ? "\(h) г" : nil, m > 0 ? "\(m) хв" : nil].compactMap { $0 }.joined(separator: " ")
    return (delta > 0 ? "Сьогодні" : "Завтра") + " · " + span
}
