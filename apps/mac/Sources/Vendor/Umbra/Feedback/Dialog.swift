import SwiftUI

public extension View {
    /// Centred dialog over a blurred scrim, in the `Modal` shell (header with close, body, footer), as tall as its
    /// content. Escape (cancel), the close button or a click on the scrim closes it.
    /// Actions are usually `Button`s with `.umbra(...)` styles, the main one last.
    func umbraDialog<Body: View, Actions: View>(
        isPresented: Binding<Bool>,
        title: String,
        @ViewBuilder content: @escaping () -> Body,
        @ViewBuilder actions: @escaping () -> Actions
    ) -> some View {
        // What lies under an open dialog leaves Escape to it (`Modal` drops its own shortcut while covered).
        environment(\.umbraModalCovered, isPresented.wrappedValue)
        .overlay {
            if isPresented.wrappedValue {
                DialogOverlay(isPresented: isPresented, title: title, content: content, actions: actions)
                    .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.15), value: isPresented.wrappedValue)
    }
}

struct DialogOverlay<Body: View, Actions: View>: View {
    @Binding var isPresented: Bool
    let title: String
    let content: () -> Body
    let actions: () -> Actions
    @Environment(\.umbra) private var theme

    var body: some View {
        let p = theme.palette
        ZStack {
            p.scrim
                .background(.ultraThinMaterial.opacity(theme.translucent ? 0.6 : 0))
                .ignoresSafeArea()
                .onTapGesture { isPresented = false }
            // The shared modal shell: header with close, body, footer with the actions; Escape and a click on the scrim
            // close it. A dialog without content (a bare question) has no body zone.
            Group {
                if Body.self == EmptyView.self {
                    Modal(title, onClose: { isPresented = false }, content: { EmptyView() }, actions: actions)
                } else {
                    Modal(title, onClose: { isPresented = false }) {
                        content()
                            .font(.system(size: 12))
                            .foregroundStyle(p.fg2)
                            .lineSpacing(3)
                    } actions: {
                        actions()
                    }
                }
            }
            .environment(\.umbraModalCovered, false)
            .fixedSize(horizontal: false, vertical: true)
            .umbraSurface(.overlay, radius: Radius.lg)
            .padding(16)
        }
    }
}
