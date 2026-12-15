import Foundation

/// The server's clock as seen from this Mac: a smoothed `serverTime − now` (seconds) from `serverTime` of `state.full`
/// / `state.patch`. Timers count from `Date() + offset`, so a Mac whose clock drifts shows the server's countdown.
/// Mirror of `nextClockOffset` / `clockSkewNote` in `contracts/src/state.ts`; keep the numbers and the text in step.
@MainActor
final class ServerClock: ObservableObject {
    static let shared = ServerClock()

    /// nil until the server sent its time.
    @Published private(set) var offset: TimeInterval?

    private static let smoothing = 0.25
    private static let reset: TimeInterval = 60
    private static let noteFrom: TimeInterval = 5

    /// `serverTime` in unix ms.
    func sample(_ serverTime: Double?) {
        guard let serverTime, serverTime.isFinite else { return }
        let sample = serverTime / 1000 - Date().timeIntervalSince1970
        let next: TimeInterval
        if let previous = offset, abs(sample - previous) <= Self.reset {
            next = previous + (sample - previous) * Self.smoothing
        } else {
            next = sample
        }
        // Views redraw only when the offset moved by a quarter of a second or more.
        if offset == nil || abs(next - (offset ?? 0)) >= 0.25 { offset = next }
    }

    /// The server's now.
    func now(_ local: Date) -> Date { local.addingTimeInterval(offset ?? 0) }

    /// The quiet line under a timer, or nil while the clock is close enough.
    var note: String? {
        guard let offset, abs(offset) >= Self.noteFrom else { return nil }
        let seconds = Int(abs(offset).rounded())
        let span = seconds >= 120 ? "\(Int((Double(seconds) / 60).rounded())) хв" : "\(seconds) с"
        return "Годинник цього пристрою \(offset > 0 ? "відстає" : "поспішає") на \(span) — таймер виправлено"
    }
}
