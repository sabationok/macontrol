// TEMP umbra shim — target: Umbra/Molecules/TimeField
import SwiftUI

/// One five-row wheel from web ui-shim/TimeField.tsx. Two rows of inset at either
/// end let the first and last values snap to the same centre as all others.
struct TimeWheel: View {
    let label: String
    let count: Int
    let selected: Int
    let pick: (Int) -> Void
    @Environment(\.umbra) private var theme
    private let itemHeight: CGFloat = 32

    private var position: Binding<Int?> {
        Binding(get: { selected }, set: { next in
            if let next, next != selected { pick(next) }
        })
    }

    var body: some View {
        ScrollView(.vertical) {
            VStack(spacing: 0) {
                ForEach(0..<count, id: \.self) { n in
                    Text(TimeFieldModel.two(n))
                        .monospacedDigit()
                        .fontWeight(n == selected ? .semibold : .regular)
                        .foregroundStyle(n == selected ? theme.palette.accent : theme.palette.fg2)
                        .frame(maxWidth: .infinity)
                        .frame(height: itemHeight)
                        .contentShape(Rectangle())
                        .onTapGesture { pick(n) }
                }
            }
            .scrollTargetLayout()
        }
        .scrollIndicators(.hidden)
        .contentMargins(.vertical, itemHeight * 2, for: .scrollContent)
        .scrollTargetBehavior(.viewAligned)
        .scrollPosition(id: position, anchor: .center)
        .frame(height: itemHeight * 5)
        .background(theme.palette.surface2, in: RoundedRectangle(cornerRadius: Radius.md))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityValue(TimeFieldModel.two(selected))
        .accessibilityAdjustableAction { direction in
            pick(min(count - 1, max(0, selected + (direction == .increment ? 1 : -1))))
        }
    }
}
