// TEMP umbra shim — target: Umbra Header (navOf / NavHeader belongs to macontrol-navigation, Part B)
import SwiftUI

/// @ui NavHeader — the page header with the path to the current page.
/// @spec Same surface as Umbra `Header`. Crumbs and the current name use the row-title size, the current one is
///       bold. Adaptive (`docs/shell-layout-spec.md` § Navigation): the full chain, then first crumb + «…» (a menu
///       with the folded middle crumbs) + current, then only the current name next to «‹». The current name
///       truncates at the end, never clips. `asTitle` (the tab owner's own page): no crumbs, the name is the page
///       title (`Font.xl`) and the header is higher; one level deeper it shrinks into crumbs (`Font.sm`, current
///       bold) and the header gets lower. Animated, none under Reduce Motion.
/// @keywords header, crumbs, breadcrumbs, шапка, крихти
struct NavHeader<Trailing: View>: View {
    private let title: String
    private let crumbs: [Crumb]
    private let onBack: (() -> Void)?
    private let onMenu: (() -> Void)?
    private let onCrumb: ((Crumb) -> Void)?
    private let onCurrent: (() -> Void)?
    private let chip: String?
    private let asTitle: Bool
    private let trailing: Trailing
    @Environment(\.umbra) private var theme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(_ title: String, crumbs: [Crumb] = [], onBack: (() -> Void)? = nil,
         onMenu: (() -> Void)? = nil, onCrumb: ((Crumb) -> Void)? = nil, onCurrent: (() -> Void)? = nil, chip: String? = nil, asTitle: Bool = false,
         @ViewBuilder trailing: () -> Trailing) {
        self.title = title
        self.asTitle = asTitle
        self.chip = chip
        self.crumbs = crumbs
        self.onBack = onBack
        self.onMenu = onMenu
        self.onCrumb = onCrumb
        self.onCurrent = onCurrent
        self.trailing = trailing()
    }

    var body: some View {
        HStack(spacing: 6) {
            if let onMenu { IconButton("sidebar.left", label: "Меню", action: onMenu) }
            if let onBack { IconButton("chevron.left", label: "Назад", action: onBack) }
            ViewThatFits(in: .horizontal) {
                if asTitle {
                    currentOnly
                } else {
                    chain(folded: false)
                    chain(folded: crumbs.count > 1)
                    currentOnly
                }
            }
            .padding(.leading, onBack == nil && onMenu == nil ? 0 : 2)
            .layoutPriority(1)
            Spacer(minLength: 0)
                .frame(height: bandHeight)
                .background { WindowDragArea() }
            trailing
        }
        .frame(height: bandHeight)
        .animation(reduceMotion ? nil : Motion.ease, value: asTitle)
    }

    /// Title mode is higher than the crumb line.
    private var bandHeight: CGFloat { asTitle ? Layout.headerHeight + 14 : Layout.headerHeight }
    private var rowTitle: SwiftUI.Font { asTitle ? Umbra.Font.xl : Umbra.Font.sm }

    /// The full chain, or the first crumb + «…» + current. Never truncates: when it does not fit, the next variant is used.
    private func chain(folded: Bool) -> some View {
        let p = theme.palette
        return HStack(spacing: 6) {
            if folded, let first = crumbs.first {
                crumbButton(first)
                separator
                MenuButton(crumbs.dropFirst().map { crumb in
                    MenuEntry(id: crumb.id, title: crumb.title) { onCrumb?(crumb) }
                }, label: "Шлях", symbol: "ellipsis")
                separator
            } else {
                ForEach(crumbs) { crumb in
                    crumbButton(crumb)
                    separator
                }
            }
            current.fixedSize(horizontal: true, vertical: false)
        }
        .foregroundStyle(p.fg2)
    }

    /// Only the current name; it takes what is left and ends with an ellipsis.
    private var currentOnly: some View {
        current.frame(minWidth: 0, alignment: .leading)
    }

    private var current: some View {
        HStack(spacing: 6) {
            Text(title)
                .font(rowTitle.weight(asTitle ? .bold : .semibold))
                .foregroundStyle(theme.palette.fg)
                .lineLimit(1)
                .truncationMode(.tail)
            // `.u-chip` right after the title (the page's scope, «лише в локальній мережі»).
            if let chip { Chip(chip).padding(.leading, 4) }
        }
        // On a tab of the owner the owner's name opens the owner's own page.
        .allowsHitTesting(onCurrent != nil)
        .onTapGesture { onCurrent?() }
        .frame(height: bandHeight)
        .background { WindowDragArea() }
    }

    private func crumbButton(_ crumb: Crumb) -> some View {
        Button(crumb.title) { onCrumb?(crumb) }
            .buttonStyle(.plain)
            .font(rowTitle)
            .foregroundStyle(theme.palette.fg2)
            .lineLimit(1)
            .fixedSize(horizontal: true, vertical: false)
    }

    private var separator: some View {
        Image(systemName: "chevron.right")
            .font(.system(size: 10, weight: .semibold))
            .foregroundStyle(theme.palette.fg3)
            .frame(width: 14, height: 14)
    }
}

extension NavHeader where Trailing == EmptyView {
    init(_ title: String, crumbs: [Crumb] = [], onBack: (() -> Void)? = nil,
         onMenu: (() -> Void)? = nil, onCrumb: ((Crumb) -> Void)? = nil, onCurrent: (() -> Void)? = nil, chip: String? = nil, asTitle: Bool = false) {
        self.init(title, crumbs: crumbs, onBack: onBack, onMenu: onMenu, onCrumb: onCrumb, onCurrent: onCurrent, chip: chip, asTitle: asTitle) { EmptyView() }
    }
}
