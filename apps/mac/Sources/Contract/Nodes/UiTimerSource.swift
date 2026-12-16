import Foundation

/// The matched `UiTimerSource` with the values of its state paths (`variant.kind` plus its fields, flattened).
struct UiTimerSource: Decodable, Hashable {
    enum Kind: String, Decodable { case countdown, paused, plan, fixed }
    /// Unknown kind from a newer server → nil, drawn as the node's `value`.
    var kind: Kind?
    var tone: UiTone?
    var caption: String?
    var value: String?
    /// countdown: the end and the start, read from the state (null without a session).
    var until: Date?
    var from: Date?
    /// paused: the frozen remaining seconds.
    var remaining: Double?
    /// plan: the server's plan, the draft row it may be overridden by, and seconds per option value.
    var plan: SessionPlan?
    var draft: UiSettingRef?
    var seconds: [String: Double]?

    private enum Key: String, CodingKey { case kind, tone, caption, value, until, from, remaining, plan, draft, seconds }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Key.self)
        kind = ((try? c.decodeIfPresent(String.self, forKey: .kind)) ?? nil).flatMap(Kind.init(rawValue:))
        tone = try? c.decodeIfPresent(UiTone.self, forKey: .tone)
        caption = try? c.decodeIfPresent(String.self, forKey: .caption)
        value = try? c.decodeIfPresent(String.self, forKey: .value)
        until = (try? c.decodeIfPresent(Date.self, forKey: .until)) ?? nil
        from = (try? c.decodeIfPresent(Date.self, forKey: .from)) ?? nil
        remaining = try? c.decodeIfPresent(Double.self, forKey: .remaining)
        plan = try? c.decodeIfPresent(SessionPlan.self, forKey: .plan)
        draft = try? c.decodeIfPresent(UiSettingRef.self, forKey: .draft)
        seconds = try? c.decodeIfPresent([String: Double].self, forKey: .seconds)
    }
}
