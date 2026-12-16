import Foundation

/// What a timer draws, computed apart from the view (port of `web/src/sdui/timer-model.ts`, owner 2026-12-10): the
/// text, the caption, the tone or the fraction of time left. `TimerNode` only renders it.
struct TimerModel: Equatable {
    var text: String
    var caption: String?
    var tone: UiTone?
    /// Fraction of the time left (a countdown with `from`): the colour and the bar.
    var fraction: Double?
    /// The countdown runs: the second ticks, the sound toy makes sense.
    var ticking: Bool
    /// The quiet line at the bottom when this Mac's clock is off the server's (`ServerClock.note`).
    var note: String? = nil

    func noted(_ note: String?) -> TimerModel {
        var model = self
        model.note = note
        return model
    }

    /// What the clock must do for this node: a countdown ticks every second, a plan («до HH:MM») every 15 s.
    static func schedule(_ node: UiTimer) -> (active: Bool, interval: TimeInterval) {
        if node.source != nil || node.sources != nil {
            switch node.source?.kind {
            case .countdown?: return (true, 1)
            case .plan?: return (true, 15)
            default: return (false, 1)
            }
        }
        if node.until != nil { return (true, 1) }
        return (node.plan != nil, 15)
    }

    /// The source picked by `AppStateJSON.resolve` (its paths already read), the session draft's pick for the
    /// duration row, and the clock. A layout without `sources` (an older server) takes the old fields.
    static func make(_ node: UiTimer, draft: UiScalar?, now: Date) -> TimerModel {
        guard let source = node.source else {
            return node.sources == nil ? legacy(node, now: now) : TimerModel(text: node.value, caption: node.caption, tone: node.tone, ticking: false)
        }
        switch source.kind {
        case .countdown?:
            guard let until = source.until, let left = remaining(until, now) else {
                return TimerModel(text: source.value ?? node.value, tone: source.tone, ticking: false)
            }
            var fraction: Double?
            if let from = source.from, until > from { fraction = min(1, max(0, until.timeIntervalSince(now) / until.timeIntervalSince(from))) }
            let caption = source.caption.map { "\($0) \(timeText(until))" }
            return TimerModel(text: left, caption: caption, tone: source.tone, fraction: fraction, ticking: true)
        case .paused?:
            let seconds = max(0, Int(source.remaining ?? 0))
            return TimerModel(text: clock(seconds) ?? "0:00:00", caption: source.caption, tone: source.tone, ticking: false)
        case .plan?:
            // The length picked in the start form before «Старт» wins over the server's plan; a clock end stays the server's.
            var plan = source.plan
            if let draft, let seconds = draftSeconds(optionValue(draft), source.seconds) {
                if plan == nil { plan = .seconds(seconds) } else if case .seconds = plan { plan = .seconds(seconds) }
            }
            guard let plan else { return TimerModel(text: "—", tone: source.tone, ticking: false) }
            return planned(plan, caption: source.caption, tone: source.tone, now: now)
        case .fixed?, nil:
            return TimerModel(text: source.value ?? node.value, caption: source.caption, tone: source.tone, ticking: false)
        }
    }

    private static func legacy(_ node: UiTimer, now: Date) -> TimerModel {
        if let until = node.until {
            guard let left = remaining(until, now) else { return TimerModel(text: node.value, caption: node.caption, tone: node.tone, ticking: false) }
            var fraction: Double?
            if let from = node.from, until > from { fraction = min(1, max(0, until.timeIntervalSince(now) / until.timeIntervalSince(from))) }
            let caption = node.untilCaption.map { "\($0) \(timeText(until))" } ?? node.caption
            return TimerModel(text: left, caption: caption, tone: node.tone, fraction: fraction, ticking: true)
        }
        if let seconds = node.remainingSeconds {
            return TimerModel(text: clock(max(0, Int(seconds))) ?? "0:00:00", caption: node.caption, tone: node.tone, ticking: false)
        }
        if let plan = node.plan { return planned(plan, caption: node.planCaption, tone: node.tone, now: now) }
        return TimerModel(text: node.value, caption: node.caption, tone: node.tone, ticking: false)
    }

    /// The plan's length to its end (whole minutes, at least one) as H:MM:00, and «<caption> HH:MM».
    private static func planned(_ plan: SessionPlan, caption: String?, tone: UiTone?, now: Date) -> TimerModel {
        let end = plan.end(from: now)
        let minutes = max(1, Int((end.timeIntervalSince(now) / 60).rounded()))
        return TimerModel(text: clock(minutes * 60) ?? "0:00:00", caption: caption.map { "\($0) \(timeText(end))" }, tone: tone, ticking: false)
    }

    /// An option value as the select sends it: a number without its «.0», as `String(value)` on the web.
    /// Seconds of the picked option; a custom length (minutes) is not in the server's table.
    private static func draftSeconds(_ value: String, _ table: [String: Double]?) -> Double? {
        guard let table else { return nil }
        if let seconds = table[value] { return seconds }
        guard let minutes = Double(value), minutes > 0 else { return nil }
        return minutes * 60
    }

    private static func optionValue(_ value: UiScalar) -> String {
        switch value {
        case .string(let s): return s
        case .number(let n): return n.rounded() == n ? String(Int(n)) : String(n)
        case .bool(let b): return b ? "true" : "false"
        }
    }

    /// Like the web clock, display the end in the device's current time zone.
    private static func timeText(_ date: Date) -> String {
        date.formatted(.verbatim(
            "\(hour: .twoDigits(clock: .twentyFourHour, hourCycle: .zeroBased)):\(minute: .twoDigits)",
            locale: Locale(identifier: "uk_UA"),
            timeZone: .current,
            calendar: Calendar(identifier: .gregorian)
        ))
    }
}
