import Foundation

struct SleeperFade {
    private var next = Date.distantPast
    private var from: Int?
    private var sent: Int?
    private var userTook = false

    mutating func update(link: SessionLink, lease: String, left: TimeInterval, enabled: Bool, until: Date) {
        let now = Date()
        guard left > 0, left <= 300, now >= next, !userTook else { return }
        next = now.addingTimeInterval(10)
        guard enabled else {
            if from != nil { link.release("fade", lease) }
            from = nil
            sent = nil
            return
        }
        guard let current = SoundService.volume(), link.ref("timer", lease) != nil else { return }
        if let sent, abs(current - sent) > 3 {
            userTook = true
            link.release("fade", lease)
            return
        }
        guard let original = from ?? (current > 0 ? current : nil) else { return }
        let target = Int((Double(original) * left / 300).rounded())
        guard target != sent else { return }
        from = original
        sent = target
        link.apply("fade", lease, options: ["volume": ["up": target, "down": original], "until": IsoDate.string(until)])
    }
}
