import SwiftUI

/// Whether a modal lies under another overlay (a confirm over a settings sheet): then the top one owns Escape.
private struct ModalCoveredKey: EnvironmentKey { static let defaultValue = false }

public extension EnvironmentValues {
    var umbraModalCovered: Bool {
        get { self[ModalCoveredKey.self] }
        set { self[ModalCoveredKey.self] = newValue }
    }
}

/// Modal shell (`.u-modal`) with three zones: a header (title, an accessory such as a status badge, close), a body
/// that is the only part to scroll, sized to its content up to `maxBodyHeight`, and a footer with the actions
/// (secondary first, the primary last). Escape, the close button, `cancel` (a ghost button first in the footer) and a
/// click on the dialog's scrim go through one close path to `onClose`; for a modal with changes that is «Скасувати».
/// With `confirmDiscard` and `dirty` that path first asks «Зміни не збережено — закрити?». Used for confirms, forms
/// and modal sections alike.
public struct Modal<Accessory: View, Content: View, Actions: View>: View {
    private let title: String
    private let width: CGFloat?
    private let maxBodyHeight: CGFloat
    private let onClose: () -> Void
    private let cancel: String?
    private let confirmDiscard: Bool
    private let dirty: Bool
    private let accessory: Accessory
    private let content: Content
    private let actions: Actions
    @State private var bodyHeight: CGFloat = 0
    @State private var asking = false
    @Environment(\.umbra) private var theme
    @Environment(\.umbraModalCovered) private var covered

    public init(_ title: String, width: CGFloat? = nil, maxBodyHeight: CGFloat = 560, cancel: String? = nil,
                confirmDiscard: Bool = false, dirty: Bool = false, onClose: @escaping () -> Void,
                @ViewBuilder accessory: () -> Accessory, @ViewBuilder content: () -> Content,
                @ViewBuilder actions: () -> Actions) {
        self.title = title
        self.width = width
        self.maxBodyHeight = maxBodyHeight
        self.cancel = cancel
        self.confirmDiscard = confirmDiscard
        self.dirty = dirty
        self.onClose = onClose
        self.accessory = accessory()
        self.content = content()
        self.actions = actions()
    }

    public var body: some View {
        let p = theme.palette
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Text(title).font(.system(size: 15, weight: .semibold)).foregroundStyle(p.fg).lineLimit(1)
                accessory
                Spacer(minLength: 8)
                IconButton("xmark", label: "Закрити", action: requestClose)
            }
            .padding(.leading, 22)
            .padding(.trailing, 14)
            .padding(.vertical, 12)
            // No body zone for a bare question (a confirm with only a title and its buttons).
            if Content.self != EmptyView.self {
                Rectangle().fill(p.line).frame(height: 1)
                ScrollView {
                    content
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.horizontal, 22)
                        .padding(.vertical, 18)
                        .onGeometryChange(for: CGFloat.self, of: \.size.height) { bodyHeight = $0 }
                }
                .scrollBounceBehavior(.basedOnSize)
                .frame(height: min(max(bodyHeight, 1), maxBodyHeight))
            }
            Rectangle().fill(p.line).frame(height: 1)
            HStack(spacing: 8) {
                Spacer(minLength: 0)
                if let cancel { Button(cancel, action: requestClose).buttonStyle(.umbra(.ghost)) }
                actions
            }
            .padding(.horizontal, 22)
            .padding(.vertical, 12)
        }
        .frame(width: width)
        .frame(minWidth: width == nil ? 300 : nil, maxWidth: width == nil ? 460 : nil, alignment: .leading)
        // TODO(cleanup): upstream to swift-umbra-lib (glass modal)
        // Frosted glass like a system dialog: the content behind the sheet is blurred and shows through.
        .background(VisualEffect(.hudWindow, blending: .behindWindow, state: .active))
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .accessibilityAddTraits(.isModal)
        .onExitCommand { if !covered && !asking { requestClose() } }
        // Escape = close even when nothing has the focus (an overlay takes none): a hidden `cancelAction` button reaches
        // the window's key equivalents. Only the top modal has it, so Escape closes one layer at a time.
        .background {
            if !covered && !asking {
                Button("") { requestClose() }
                    .keyboardShortcut(.cancelAction)
                    .opacity(0)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
        }
        .umbraDialog(isPresented: $asking, title: "Зміни не збережено — закрити?") {
            EmptyView()
        } actions: {
            Button("Лишитись") { asking = false }.buttonStyle(.umbra(.ghost))
            Button("Закрити") {
                asking = false
                onClose()
            }
            .buttonStyle(.umbra(.accent))
        }
    }

    /// The one close path: with unsaved changes and `confirmDiscard` it asks first.
    private func requestClose() {
        if confirmDiscard && dirty { asking = true } else { onClose() }
    }
}

public extension Modal where Accessory == EmptyView {
    init(_ title: String, width: CGFloat? = nil, maxBodyHeight: CGFloat = 560, cancel: String? = nil,
         confirmDiscard: Bool = false, dirty: Bool = false, onClose: @escaping () -> Void,
         @ViewBuilder content: () -> Content, @ViewBuilder actions: () -> Actions) {
        self.init(title, width: width, maxBodyHeight: maxBodyHeight, cancel: cancel, confirmDiscard: confirmDiscard,
                  dirty: dirty, onClose: onClose,
                  accessory: { EmptyView() }, content: content, actions: actions)
    }
}
