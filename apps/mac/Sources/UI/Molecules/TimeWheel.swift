// TEMP umbra shim — target: Umbra/Molecules/TimeField
import AppKit
import SwiftUI

/// Three fixed slots. Only their values change when the wheel turns.
struct TimeWheel: View {
    let label: String
    let count: Int
    /// What one notch adds: the wheel holds `0, step, … (count - 1) * step`.
    var step = 1
    let selected: Int
    let pick: (Int) -> Void
    @Environment(\.umbra) private var theme

    private func value(_ offset: Int) -> Int {
        TimeFieldModel.wheelValue(selected / step, count: count, steps: offset) * step
    }

    var body: some View {
        VStack(spacing: 0) {
            ForEach(-1...1, id: \.self) { offset in
                let current = offset == 0
                Text(TimeFieldModel.two(value(offset)))
                    .font(current ? Umbra.Font.display.weight(.semibold) : Umbra.Font.lg)
                    .monospacedDigit()
                    .scaleEffect(current ? 0.82 : 1)
                    .foregroundStyle(current ? theme.palette.accent : theme.palette.fg.opacity(0.6))
                    .frame(maxWidth: .infinity)
                    .frame(minHeight: Umbra.Layout.rowMinHeight * (current ? 1 : 0.625))
                    .background(current ? theme.palette.accentSoft : .clear,
                                in: RoundedRectangle(cornerRadius: Radius.md))
                    .contentShape(Rectangle())
                    .onTapGesture { pick(value(offset)) }
            }
        }
        .overlay { WheelScroll { pick(value($0)) } }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityValue(TimeFieldModel.two(selected))
        .accessibilityAdjustableAction { direction in
            pick(value(direction == .increment ? 1 : -1))
        }
    }
}

/// Receive scroll events only over this wheel. Clicks stay with the SwiftUI rows.
private struct WheelScroll: NSViewRepresentable {
    let turn: (Int) -> Void

    func makeNSView(context: Context) -> Receiver { Receiver() }
    func updateNSView(_ view: Receiver, context: Context) { view.turn = turn }

    final class Receiver: NSView {
        var turn: ((Int) -> Void)?
        private var motion = TimeFieldModel.WheelDelta()

        override func hitTest(_ point: NSPoint) -> NSView? {
            guard NSApp.currentEvent?.type == .scrollWheel else { return nil }
            return super.hitTest(point)
        }

        override func scrollWheel(with event: NSEvent) {
            guard !event.modifierFlags.contains(.control) else {
                super.scrollWheel(with: event)
                return
            }
            // AppKit reports positive Y for up, the inverse of browser deltaY.
            let step = motion.consume(-event.scrollingDeltaY, precise: event.hasPreciseScrollingDeltas,
                                      at: event.timestamp)
            if step != 0 { turn?(step) }
        }
    }
}
