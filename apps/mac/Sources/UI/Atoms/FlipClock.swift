// TEMP umbra shim — target: Umbra/Atoms/FlipClock
import SwiftUI

/// Port of `FlipText` in umbra-ui `packages/web/src/motion/FlipText.tsx` (`.u-flip`): each digit is a two-half card; a changed one
/// flips (the upper flap falls, then the lower one lands). A colon stays a plain sign.
struct FlipClock: View {
    let text: String
    let ink: Color

    var body: some View {
        HStack(spacing: 3) {
            ForEach(Array(text.enumerated()), id: \.offset) { _, ch in
                if ch == ":" {
                    Text(":").font(.system(size: 38, weight: .semibold)).foregroundStyle(ink).opacity(0.7)
                } else {
                    FlipCard(ch: ch, ink: ink)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(text)
    }
}

private struct FlipCard: View {
    let ch: Character
    let ink: Color
    @Environment(\.umbra) private var theme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.sduiMotion) private var motion
    /// Static lower half: the old digit until the lower flap has landed.
    @State private var lower: Character
    @State private var upFlap: Character?
    @State private var downFlap: Character?
    @State private var upAngle = 0.0
    @State private var downAngle = 90.0

    private let size = CGSize(width: 40, height: 58)

    init(ch: Character, ink: Color) {
        self.ch = ch
        self.ink = ink
        _lower = State(initialValue: ch)
    }

    var body: some View {
        ZStack {
            half(ch, top: true)
            half(lower, top: false)
            if let upFlap {
                half(upFlap, top: true)
                    .rotation3DEffect(.degrees(upAngle), axis: (1, 0, 0), anchor: .bottom, perspective: 0.5)
                    .brightness(-0.45 * abs(upAngle) / 90)
            }
            if let downFlap {
                half(downFlap, top: false)
                    .rotation3DEffect(.degrees(downAngle), axis: (1, 0, 0), anchor: .top, perspective: 0.5)
                    .brightness(0.3 * downAngle / 90)
            }
        }
        .frame(width: size.width, height: size.height)
        .onChange(of: ch) { old, new in flip(from: old, to: new) }
    }

    private func half(_ c: Character, top: Bool) -> some View {
        let p = theme.palette
        let shape = UnevenRoundedRectangle(topLeadingRadius: top ? 6 : 0, bottomLeadingRadius: top ? 0 : 6,
                                           bottomTrailingRadius: top ? 0 : 6, topTrailingRadius: top ? 6 : 0,
                                           style: .continuous)
        return Text(String(c))
            .font(.system(size: 46, weight: .semibold).monospacedDigit())
            .foregroundStyle(ink)
            .frame(width: size.width, height: size.height)
            .frame(height: size.height / 2, alignment: top ? .top : .bottom)
            .clipped()
            .background {
                LinearGradient(colors: top ? [p.surface3, p.surface2.opacity(0.9)] : [p.surface2, p.surface2.opacity(0.85)],
                               startPoint: .top, endPoint: .bottom)
                    .overlay(alignment: top ? .bottom : .top) {
                        Rectangle().fill(p.bgSolid).frame(height: 0.75)
                    }
            }
            .clipShape(shape)
            .frame(height: size.height, alignment: top ? .top : .bottom)
    }

    private func flip(from old: Character, to new: Character) {
        guard !reduceMotion, motion else { lower = new; upFlap = nil; downFlap = nil; return }
        upFlap = old
        upAngle = 0
        downFlap = new
        downAngle = 90
        withAnimation(.timingCurve(0.55, 0, 0.9, 0.4, duration: 0.19)) {
            upAngle = -90
        } completion: {
            upFlap = nil
            withAnimation(.timingCurve(0.2, 0.9, 0.3, 1.25, duration: 0.17)) {
                downAngle = 0
            } completion: {
                guard ch == new else { return }
                lower = new
                downFlap = nil
            }
        }
    }
}
