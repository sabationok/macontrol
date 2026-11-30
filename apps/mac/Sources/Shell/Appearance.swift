import SwiftUI

/// Port of `web/src/shell/appearance.tsx` (`AppearanceSection`).
/// «Вигляд»: drawn by the client itself as the first section of the server's «Налаштування» page (`settings`).
/// The server knows nothing about it; the value lives in this client only (`ThemeChoice`).
struct AppearanceSection: View {
    @Binding var theme: ThemeChoice
    @AppStorage(TimerMotion.key) private var timerMotion = TimerMotion.defaultOn

    var body: some View {
        Section("Вигляд") {
            Panel {
                Row("Тема") {
                    Segmented(selection: $theme,
                                   options: ThemeChoice.allCases.map { Option($0, $0.label) })
                }
                SwitchRow("Анімація таймера", hint: "Цифри відліку вкочуються згори", isOn: $timerMotion)
            }
        }
    }
}

/// Port of `TIMER_MOTION_KEY` in `web/src/shell/theme-boot.ts`: rolling digits of the session timer, on by default.
/// A view preference of this client like the theme; the server never sees it.
enum TimerMotion {
    static let key = "timerMotion"
    static let defaultOn = true
}
