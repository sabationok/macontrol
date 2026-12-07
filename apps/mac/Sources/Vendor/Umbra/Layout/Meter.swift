import SwiftUI

/// Meter row (`.u-meter-row`): "used so much of a limit". Label and value label in one head line, a 6 pt capsule
/// filled by `share` (0…1, clamped) in `tone`, an optional hint under it. Threshold colours stay in the consumer:
/// it passes the tone.
public struct Meter: View {
    private let label: String
    private let share: Double
    private let valueLabel: String?
    private let hint: String?
    private let symbol: String?
    private let iconTone: Tone?
    private let tone: Tone
    @Environment(\.umbra) private var theme

    public init(_ label: String, share: Double, valueLabel: String? = nil, hint: String? = nil,
                symbol: String? = nil, iconTone: Tone? = nil, tone: Tone = .accent) {
        self.label = label
        self.share = share
        self.valueLabel = valueLabel
        self.hint = hint
        self.symbol = symbol
        self.iconTone = iconTone
        self.tone = tone
    }

    private var clamped: Double { share.isFinite ? min(max(share, 0), 1) : 0 }

    public var body: some View {
        let p = theme.palette
        HStack(spacing: 12) {
            if let symbol {
                RowIcon(symbol, tone: iconTone)
            }
            VStack(alignment: .leading, spacing: 6) {
                HStack(alignment: .firstTextBaseline, spacing: 12) {
                    Text(label).font(.system(size: 12)).foregroundStyle(p.fg)
                    Spacer(minLength: 0)
                    if let valueLabel {
                        Text(valueLabel)
                            .font(.system(size: 12).monospacedDigit())
                            .foregroundStyle(p.fg2)
                            .multilineTextAlignment(.trailing)
                    }
                }
                bar(p)
                if let hint {
                    Text(hint).font(Font.xs).foregroundStyle(p.fg3).lineSpacing(2)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
        .frame(minHeight: Layout.rowMinHeight)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityValue(valueLabel ?? "\(Int((clamped * 100).rounded()))%")
        .accessibilityHint(hint ?? "")
    }

    private func bar(_ p: Palette) -> some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(p.lineStrong)
                Capsule().fill(tone.color(p)).frame(width: geo.size.width * clamped)
            }
            .clipShape(Capsule())
        }
        .frame(height: 6)
        .animation(.easeOut(duration: 0.3), value: clamped)
    }
}
