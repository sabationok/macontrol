import Foundation

/// Гасить екран один раз за кожен період бездіяльності і ніколи — поки якась аппка тримає екран (DisplayAssertions).
struct IdleDisplayDimmer {
    private var fired = false

    mutating func shouldTurnOff(limit: Int?) -> Bool {
        let idle = DisplayService.idleSeconds()
        if idle < 2 { fired = false }
        guard let limit, !fired, idle >= Double(limit) else { return false }
        // Утримання перевіряємо лише перед тим, як гасити; поки воно є, спробуємо знову на наступному тіку.
        guard !DisplayAssertions.displayHeld() else { return false }
        fired = true
        return true
    }
}
