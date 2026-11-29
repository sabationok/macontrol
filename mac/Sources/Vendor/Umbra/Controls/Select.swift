import AppKit
import SwiftUI

/// How `Select` shows its options.
public enum SelectStyle {
    /// Themed Umbra list in a popover under the field (`.u-select`).
    case list
    /// The system menu over the field, the selected item on top of it, like `NSPopUpButton`.
    case menu
}

/// Select (`.u-select`): a raised field with a chevron; the options open in a themed popover list, or with
/// `style: .menu` in the system menu.
public struct Select<Value: Hashable>: View {
    @Binding private var selection: Value
    private let options: [Option<Value>]
    private let label: String
    private let fullWidth: Bool
    private let style: SelectStyle
    @State private var open = false
    @State private var anchor = SelectAnchor()
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.umbra) private var theme

    public init(_ label: String, selection: Binding<Value>, options: [Option<Value>], fullWidth: Bool = false,
                style: SelectStyle = .list) {
        self.label = label
        _selection = selection
        self.options = options
        self.fullWidth = fullWidth
        self.style = style
    }

    public var body: some View {
        let p = theme.palette
        let shape = RoundedRectangle(cornerRadius: Radius.sm, style: .continuous)
        Button {
            switch style {
            case .list: open.toggle()
            case .menu: popUpMenu()
            }
        } label: {
            HStack(spacing: 8) {
                Text(options.first { $0.value == selection }?.label ?? "—")
                    .lineLimit(1)
                    .truncationMode(.tail)
                    .frame(maxWidth: fullWidth ? .infinity : 220, alignment: .leading)
                    .fixedSize(horizontal: !fullWidth, vertical: false)
                Image(systemName: "chevron.down")
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundStyle(p.fg3)
                    .frame(width: 12, height: 12)
            }
            .font(.system(size: 12))
            .foregroundStyle(p.fg)
            .padding(.leading, 10)
            .padding(.trailing, 8)
            .frame(minHeight: fullWidth ? 36 : 30)
            .background(p.surface2, in: shape)
            .overlay(shape.strokeBorder(open ? p.accent : p.lineStrong, lineWidth: 1))
            .contentShape(shape)
            .background(SelectAnchorView(box: anchor))
        }
        .buttonStyle(.plain)
        .opacity(isEnabled ? 1 : 0.45)
        .accessibilityLabel(label)
        .popover(isPresented: $open, arrowEdge: .bottom) {
            MenuList {
                ForEach(options) { option in
                    MenuItemView(title: option.label,
                                      symbol: option.value == selection ? "checkmark" : nil,
                                      variant: nil, hint: nil, disabled: option.disabled) {
                        selection = option.value
                        open = false
                    }
                }
            }
            .umbraThemed(theme)
        }
    }

    /// The system menu with the selected item placed over the field. `popUp` tracks the menu until it closes, so the
    /// target lives long enough.
    private func popUpMenu() {
        guard let view = anchor.view else { return }
        let target = SelectMenuTarget { index in selection = options[index].value }
        let menu = NSMenu()
        menu.autoenablesItems = false
        menu.minimumWidth = view.bounds.width
        menu.appearance = NSAppearance(named: theme.scheme == .light ? .aqua : .darkAqua)
        var current: NSMenuItem?
        for (index, option) in options.enumerated() {
            let item = NSMenuItem(title: option.label, action: #selector(SelectMenuTarget.choose(_:)), keyEquivalent: "")
            item.target = target
            item.tag = index
            item.isEnabled = !option.disabled
            if option.value == selection {
                item.state = .on
                current = item
            }
            menu.addItem(item)
        }
        let top = view.isFlipped ? 0 : view.bounds.height
        menu.popUp(positioning: current, at: NSPoint(x: 0, y: top), in: view)
        withExtendedLifetime(target) {}
    }
}

/// The field's AppKit view: the system menu opens over it.
@MainActor
private final class SelectAnchor {
    weak var view: NSView?
}

private struct SelectAnchorView: NSViewRepresentable {
    let box: SelectAnchor

    func makeNSView(context: Context) -> NSView {
        let view = NSView()
        box.view = view
        return view
    }

    func updateNSView(_ view: NSView, context: Context) {
        box.view = view
    }
}

private final class SelectMenuTarget: NSObject {
    let pick: (Int) -> Void

    init(_ pick: @escaping (Int) -> Void) {
        self.pick = pick
    }

    @objc func choose(_ item: NSMenuItem) {
        pick(item.tag)
    }
}

extension View {
    /// Popovers start a new environment; carry the theme into them.
    func umbraThemed(_ theme: Theme) -> some View {
        environment(\.umbra, theme)
            .preferredColorScheme(theme.scheme)
            .foregroundStyle(theme.palette.fg)
            .tint(theme.palette.accent)
    }
}
