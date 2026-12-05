import CoreGraphics
import Foundation

/// Гасіння екрана. Root не потрібен.
enum DisplayService {
    /// Секунди від останнього руху миші чи натискання клавіші.
    static func idleSeconds() -> TimeInterval {
        guard let anyInput = CGEventType(rawValue: ~0) else { return 0 }
        return CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: anyInput)
    }

    static func sleepNow() {
        _ = Shell.run("/usr/bin/pmset", ["displaysleepnow"])
    }
}

/// Гасить екран один раз за кожен період бездіяльності і ніколи — поки якась аппка тримає екран (DisplayAssertions).
struct IdleDisplayDimmer {
    private var fired = false

    mutating func update(limit: Int?) {
        let idle = DisplayService.idleSeconds()
        if idle < 2 { fired = false }
        guard let limit, !fired, idle >= Double(limit) else { return }
        // Утримання перевіряємо лише перед тим, як гасити; поки воно є, спробуємо знову на наступному тіку.
        guard !DisplayAssertions.displayHeld() else { return }
        fired = true
        DisplayService.sleepNow()
    }
}
