import Foundation

struct UiTimer: Decodable, Hashable {
    var id: String
    var until: Date?
    var from: Date?
    var value: String
    var caption: String?
    /// With `until`: «<untilCaption> HH:MM» (the end on this Mac's clock) instead of `caption`; `until` may come from state.
    var untilCaption: String?
    var tone: UiTone?
    /// Session on pause: the remaining time, drawn frozen (H:MM:SS) while `until` is null; bound from
    /// `sessions.<module>.remainingSeconds`.
    var remainingSeconds: Double?
    /// No `until` and no pause: what «Старт» would run (`<module>.view.plan`). The renderer draws its length
    /// (H:MM:00) and «<planCaption> HH:MM» on this Mac's clock instead of `value` / `caption`.
    var plan: SessionPlan?
    var planCaption: String?
    /// `UiTimer.sources` after `AppStateJSON.resolve`: the source that matched the state, its paths already read.
    /// Present → the fields above (but `value` as a fallback) are not used.
    var source: UiTimerSource?
    /// The raw `sources` (only whether they came): with them but no `source` (no state yet) the node shows `value`.
    var sources: [JSONValue]?
}
