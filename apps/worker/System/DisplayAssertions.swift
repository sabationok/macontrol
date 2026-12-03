import Foundation
import IOKit.pwr_mgt

/// Хто з аппок тримає екран увімкненим (утримання живлення macOS): відео, презентація, дзвінок. Без root і без
/// підпроцесу — `IOPMCopyAssertionsByProcess`, ті самі дані, що `pmset -g assertions`. Типи — як `KEEPER_DISPLAY_TYPES`
/// модуля keepers на сервері.
enum DisplayAssertions {
    static let displayTypes: Set<String> = ["PreventUserIdleDisplaySleep", "NoDisplaySleepAssertion"]

    /// Хтось, крім самого воркера, тримає екран.
    static func displayHeld() -> Bool {
        var byProcess: Unmanaged<CFDictionary>?
        guard IOPMCopyAssertionsByProcess(&byProcess) == kIOReturnSuccess,
              let processes = byProcess?.takeRetainedValue() as? [AnyHashable: Any] else { return false }
        let me = Int(getpid())
        for (pid, list) in processes where (pid as? Int) != me {
            for assertion in (list as? [[String: Any]]) ?? [] {
                guard let type = assertion[kIOPMAssertionTypeKey] as? String, displayTypes.contains(type) else { continue }
                // Рівень 0 — утримання відпущене, але ще в списку.
                if (assertion[kIOPMAssertionLevelKey] as? Int) == 0 { continue }
                return true
            }
        }
        return false
    }
}
