import SwiftUI

/// Renders a `TimerModel` only: flip cards, the wheel or plain digits, the bar and the caption. Colour runs from green
/// to red with the fraction of time left; without a countdown it is the tone.
struct TimerView: View {
    let model: TimerModel
    let style: TimerStyle
    let listening: Bool
    /// A timer with sources keeps one height in every source (running → idle → offline never moves the page): a
    /// hidden copy with the bar and the caption line sits under it.
    var reserve = false
    @Environment(\.umbra) private var theme

    var body: some View {
        if reserve {
            ZStack(alignment: .top) {
                content(Self.full(model)).hidden().accessibilityHidden(true)
                content(model)
            }
        } else {
            content(model)
        }
    }

    /// The same model with every line present: the bar and a caption.
    private static func full(_ model: TimerModel) -> TimerModel {
        var full = model
        full.fraction = model.fraction ?? 0
        full.caption = model.caption ?? " "
        return full
    }

    @ViewBuilder
    private func content(_ model: TimerModel) -> some View {
        let ink = model.fraction.map(color)
        let digits = ink ?? model.tone?.umbra.color(theme.palette) ?? theme.palette.fg
        VStack(spacing: 0) {
            Group {
                switch style {
                case .flip: valueBody(model, color: ink) { FlipClock(text: model.text, ink: digits) }
                case .roll: valueBody(model, color: ink) { WheelText(text: model.text, ink: digits) }
                case .off: BigValue(model.text, caption: model.caption, tone: model.tone?.umbra, color: ink, progress: model.fraction)
                }
            }
            // The quiet line: this Mac's clock is off the server's (`ServerClock.note`).
            if let note = model.note {
                Text(note).font(.system(size: 11)).foregroundStyle(theme.palette.fg3).multilineTextAlignment(.center)
                    .frame(maxWidth: 320).padding(.top, -10).padding(.bottom, 14)
            }
        }
        .overlay {
            if listening {
                RoundedRectangle(cornerRadius: 12).strokeBorder((ink ?? theme.palette.fg).opacity(0.35), lineWidth: 1)
            }
        }
    }

    /// Same order and padding as `BigValue`, with an animated value (flip cards or the wheel).
    private func valueBody(_ model: TimerModel, color: Color?, @ViewBuilder value: () -> some View) -> some View {
        VStack(spacing: 10) {
            value()
            if let progress = model.fraction { Progress(progress, color: color).frame(maxWidth: 320) }
            if let caption = model.caption { Text(caption).font(.system(size: 13)).foregroundStyle(theme.palette.fg3) }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 22)
        .padding(.bottom, 18)
        .padding(.horizontal, 14)
    }

    private func color(_ fraction: Double) -> Color {
        let ok = NSColor(theme.palette.ok), danger = NSColor(theme.palette.danger)
        return Color(nsColor: danger.blended(withFraction: fraction, of: ok) ?? ok)
    }
}
