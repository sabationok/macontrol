import SwiftUI

/// Port of `web/src/shell/timer-section.tsx` (`TimerSection`).
/// «Таймер»: drawn by the client under «Вигляд» on the server's tab page «Вигляд» of «Налаштування» (`settings-appearance`); values live in this client only.
struct TimerSection: View {
    @AppStorage(TimerPrefs.styleKey) private var style = TimerPrefs.initialStyle
    @AppStorage(TimerPrefs.soundKey) private var sound = TimerSoundKind.off
    @AppStorage(TimerPrefs.secondsKey) private var seconds = 30
    @AppStorage(TimerPrefs.volumeKey) private var volume = 45.0

    var body: some View {
        Section("Таймер") {
            Panel {
                Row("Анімація", hint: "Як міняються цифри відліку") {
                    ChoiceSwitch(fill: false, selection: $style, options: TimerStyle.allCases.map { Option($0, $0.label) })
                }
                Row("Звук", hint: "Навели курсор або клікнули по таймеру — він тікає, потім сам замовкає") {
                    ChoiceSwitch(fill: false, selection: $sound, options: TimerSoundKind.allCases.map { Option($0, $0.label) })
                }
                if sound != .off {
                    Row("Скільки грати") {
                        ChoiceSwitch(fill: false, selection: $seconds, options: [Option(30, "30 с"), Option(60, "1 хв")])
                    }
                    Row("Гучність") {
                        Slider("Гучність", value: $volume, in: 0...100, step: 1).frame(width: 160)
                    }
                }
            }
        }
    }
}
