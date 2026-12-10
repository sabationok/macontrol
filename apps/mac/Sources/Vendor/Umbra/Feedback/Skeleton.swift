import SwiftUI

/// `.u-skel`: a placeholder block in place of content that is not ready yet (a tab's charts on its first frame, data
/// on its way from the server). It pulses softly; a host shows it in the content area only, never on the control
/// that asked for the content (a tab or segmented switch moves at once and is never blocked). The pulse runs only
/// while the view is on screen and its window is visible (`onWindowVisibility`); hidden, it rests at full opacity.
public struct Skeleton: View {
    private let height: CGFloat
    private let width: CGFloat?
    private let radius: CGFloat
    @State private var dim = false
    @State private var appeared = false
    @State private var visible = false
    @Environment(\.umbra) private var theme

    public init(height: CGFloat = 14, width: CGFloat? = nil, radius: CGFloat = Radius.sm) {
        self.height = height
        self.width = width
        self.radius = radius
    }

    public var body: some View {
        RoundedRectangle(cornerRadius: radius, style: .continuous)
            .fill(theme.palette.surface3)
            .opacity(dim ? 0.5 : 1)
            // Scoped to the opacity: `withAnimation(.repeatForever)` in `onAppear` would leak the endless
            // transaction onto everything laid out in the same update (measured: the frame cost 3x).
            .animation(.easeInOut(duration: 0.8).repeatForever(autoreverses: true), value: dim)
            .frame(width: width, height: height)
            .frame(maxWidth: width == nil ? .infinity : nil, alignment: .leading)
            .onAppear { appeared = true; syncPulse() }
            .onDisappear { appeared = false; syncPulse() }
            .onWindowVisibility { visible = $0; syncPulse() }
            .accessibilityHidden(true)
    }

    /// Starts the pulse once when shown in a visible window; stops it otherwise. Stopping sets `dim` without an
    /// animation, which replaces the endless one, so nothing keeps redrawing a hidden window.
    private func syncPulse() {
        let run = appeared && visible
        guard run != dim else { return }
        if run {
            dim = true
        } else {
            var still = Transaction()
            still.disablesAnimations = true
            withTransaction(still) { dim = false }
        }
    }
}
