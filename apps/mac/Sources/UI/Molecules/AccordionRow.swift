// TEMP Umbra shim — target: Umbra AccordionRow
// TODO(cleanup): delete when the lib ships an accordion with a custom head; the call sites stay.
import SwiftUI

/// @ui AccordionRow — a row whose head is any view (a progress bar, say) with a chevron at the start; the body folds.
/// @spec head: View; content: View; expanded: the start value, open or folded is view state after that.
/// @keywords accordion, row, chevron, fold, акордеон
struct AccordionRow<Head: View, Content: View>: View {
    @State private var open: Bool
    private let head: Head
    private let content: Content
    @Environment(\.umbra) private var theme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(expanded: Bool = false, @ViewBuilder head: () -> Head, @ViewBuilder content: () -> Content) {
        _open = State(initialValue: expanded)
        self.head = head()
        self.content = content()
    }

    var body: some View {
        let p = theme.palette
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 0) {
                Image(systemName: "chevron.right")
                    .font(.system(size: 11, weight: .semibold))
                    .rotationEffect(.degrees(open ? 90 : 0))
                    .foregroundStyle(p.fg3)
                    .frame(width: 14)
                    .padding(.leading, 14)
                head
            }
            .contentShape(Rectangle())
            .onTapGesture { withAnimation(reduceMotion ? nil : Motion.ease) { open.toggle() } }
            .accessibilityAddTraits(.isButton)
            .accessibilityHint(open ? "Згорнути" : "Розгорнути")
            if open {
                VStack(alignment: .leading, spacing: 0) { content }
                    .transition(.opacity)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
