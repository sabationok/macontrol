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
