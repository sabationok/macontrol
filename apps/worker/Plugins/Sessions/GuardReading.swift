import Foundation

/// Те, що охорона бачить на кожне читання стану: живлення, нагрів, кришка, сон.
struct GuardReading: Equatable {
    var power: PowerStatus
    var thermal: String
    var lidClosed: Bool
    var sleepBlocked: Bool

    /// Як `power` у контракті (`PowerSource`).
    var source: String { power.percent == nil ? "unknown" : (power.onAC ? "AC" : "BAT") }

    static func read() -> GuardReading {
        GuardReading(
            power: PowerService.battery(), thermal: PowerService.thermal(), lidClosed: ClamshellService.isClosed(),
            sleepBlocked: PowerService.isSleepBlocked() ?? false
        )
    }
}
