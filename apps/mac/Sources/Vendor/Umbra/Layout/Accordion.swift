import SwiftUI

/// Accordion (`.u-accordion`): a panel whose head (title + chevron) folds the body. Open / closed is view state,
/// starting from `expanded`. `locked` keeps the body readable but greyed and disabled, with the reason under the head
/// (shown even when folded); the head still folds.
public struct Accordion<Content: View>: View {
    private let title: String
    private let locked: String?
    private let content: Content
    @State private var open: Bool
    @Environment(\.umbra) private var theme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    public init(_ title: String, expanded: Bool = false, locked: String? = nil, @ViewBuilder content: () -> Content) {
        self.title = title
        self.locked = locked
        self.content = content()
        _open = State(initialValue: expanded)
    }

    public var body: some View {
        let p = theme.palette
        VStack(alignment: .leading, spacing: 0) {
            Button {
                withAnimation(reduceMotion ? nil : Motion.ease) { open.toggle() }
            } label: {
                HStack(spacing: 10) {
                    Text(title)
                        .font(Font.body.weight(.semibold))
                        .foregroundStyle(p.fg)
                        .lineLimit(1)
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.right")
                        .font(.system(size: 11, weight: .semibold))
                        .rotationEffect(.degrees(open ? 90 : 0))
                        .foregroundStyle(p.fg3)
                }
                .padding(.horizontal, 14)
                .frame(minHeight: Layout.rowMinHeight)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(.isHeader)
            .accessibilityHint(open ? "Згорнути" : "Розгорнути")
            if let locked {
                Note(locked)
                    .padding(.horizontal, 14)
                    .padding(.bottom, 10)
            }
            if open {
                Rectangle().fill(p.line).frame(height: 1)
                Divided { content }
                    .disabled(locked != nil)
                    .opacity(locked != nil ? 0.5 : 1)
                    .transition(.opacity)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .umbraSurface(.panel)
        .clipShape(RoundedRectangle(cornerRadius: Radius.md, style: .continuous))
    }
}
