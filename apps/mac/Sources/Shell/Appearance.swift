import SwiftUI

/// Port of `web/src/shell/appearance.tsx` (`AppearanceSection`).
/// «Вигляд»: drawn by the client itself on the server's tab page «Вигляд» of «Налаштування» (`settings-appearance`).
/// The server knows nothing about it; the values live in this client only (`ThemeChoice`).
struct AppearanceSection: View {
    @Binding var theme: ThemeChoice

    var body: some View {
        Section("Вигляд") {
            Panel {
                Row("Тема") {
                    Segmented(selection: $theme,
                                   options: ThemeChoice.allCases.map { Option($0, $0.label) })
                }
            }
        }
    }
}

/// Port of `web/src/shell/timer-prefs.ts`: the «Таймер» settings section, a view preference of this client like the theme.
enum TimerPrefs {
    static let styleKey = "timerStyle"
    static let soundKey = "timerSound"
    static let secondsKey = "timerSoundSeconds"
    static let volumeKey = "timerSoundVolume"
    /// Cards by default; whoever switched the old «Анімація таймера» (`timerMotion`) off keeps plain digits.
    static var initialStyle: TimerStyle {
        UserDefaults.standard.object(forKey: "timerMotion") as? Bool == false ? .off : .flip
    }
}

/// How the countdown's digits change: plain swap, roll down (numericText), flip cards.
enum TimerStyle: String, CaseIterable {
    case off, roll, flip
    var label: String {
        switch self {
        case .off: "Просто"
        case .roll: "Вкочування"
        case .flip: "Картки"
        }
    }
}

enum TimerSoundKind: String, CaseIterable {
    case off, tick, clack, soft
    var label: String {
        switch self {
        case .off: "Вимк."
        case .tick: "Тік"
        case .clack: "Клац"
        case .soft: "Мʼякий"
        }
    }
}
