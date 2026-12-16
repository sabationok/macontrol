// TEMP umbra shim — target: Umbra/Atoms/WheelText
import SwiftUI

/// Port of `RollingText` in umbra-ui `packages/web/src/motion/RollingText.tsx` (`.u-wheel`): a changed character turns like an odometer
/// wheel — the old one moves down and out while the new one comes in from the top, both visible on the way.
struct WheelText: View {
    let text: String
    let ink: Color

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(text.enumerated()), id: \.offset) { _, ch in WheelDigit(ch: ch, ink: ink) }
        }
        .tracking(-0.9)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(text)
    }
}

private struct WheelDigit: View {
    let ch: Character
    let ink: Color
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.sduiMotion) private var motion
    @State private var old: Character?
    /// 0: the old character in view, 1: the new one.
    @State private var progress = 1.0

    private let height: CGFloat = 52

    var body: some View {
        VStack(spacing: 0) {
            glyph(ch)
            glyph(old ?? ch)
        }
        .offset(y: -height * (1 - progress))
        .frame(height: height, alignment: .top)
        .clipped()
        .onChange(of: ch) { previous, _ in
            guard !reduceMotion, motion else { old = nil; progress = 1; return }
            old = previous
            progress = 0
            // Next run loop turn, so the jump to 0 is drawn before the animated move to 1.
            DispatchQueue.main.async {
                withAnimation(.timingCurve(0.3, 0.7, 0.2, 1, duration: 0.6)) { progress = 1 }
            }
        }
    }

    private func glyph(_ c: Character) -> some View {
        Text(String(c)).font(Font.display).foregroundStyle(ink).frame(height: height)
    }
}
