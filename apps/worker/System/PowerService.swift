import Foundation
import IOKit.ps

/// Стан живлення, нагрів і сон. Читання без root; `disablesleep` — через sudo з правилом sudoers.
enum PowerService {
    static func battery() -> PowerStatus {
        guard let info = IOPSCopyPowerSourcesInfo()?.takeRetainedValue(),
              let list = IOPSCopyPowerSourcesList(info)?.takeRetainedValue() as? [CFTypeRef]
        else { return .unknown }

        var status = PowerStatus.unknown
        for source in list {
            guard let d = IOPSGetPowerSourceDescription(info, source)?.takeUnretainedValue() as? [String: Any]
            else { continue }
            status.percent = d[kIOPSCurrentCapacityKey] as? Int
            status.onAC = (d[kIOPSPowerSourceStateKey] as? String) == kIOPSACPowerValue
        }
        return status
    }

    /// Чи заблоковано сон через `pmset disablesleep` (ким завгодно).
    /// nil — `pmset` не відповів: стан невідомий, і це не «сон увімкнено» (guard не вирішує нічого за невідомим станом).
    static func isSleepBlocked() -> Bool? {
        let result = Shell.run("/usr/bin/pmset", ["-g"])
        guard result.succeeded, !result.output.isEmpty else { return nil }
        return result.output.range(of: #"SleepDisabled\s+1"#, options: .regularExpression) != nil
    }

    /// Рівень нагріву як у контракті (ThermalLevel).
    static func thermal() -> String {
        switch ProcessInfo.processInfo.thermalState {
        case .nominal: "nominal"
        case .fair: "fair"
        case .serious: "serious"
        case .critical: "critical"
        @unknown default: "nominal"
        }
    }

    /// `pmset -a disablesleep`: true — Mac не засинає навіть із закритою кришкою. nil — виконано; інакше текст помилки.
    static func setSleepDisabled(_ disabled: Bool) -> String? {
        // -n: без правила sudoers (scripts/install.sh) sudo не питає пароль, а одразу відмовляє.
        let result = Shell.run("/usr/bin/sudo", ["-n", "/usr/bin/pmset", "-a", "disablesleep", disabled ? "1" : "0"])
        return result.succeeded ? nil : "no sudoers rule for pmset disablesleep"
    }

    /// Присипити Mac зараз. Не діє, поки сон вимкнено.
    static func sleepNow() {
        _ = Shell.run("/usr/bin/pmset", ["sleepnow"])
    }
}
