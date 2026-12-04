import SwiftUI

/// Breadcrumbs (`.s-crumbs`): the path to the current tab level, as its own row between the `Header` and the
/// `NavTabs`. Shown only below the second level: the header already names the top item and the tabs are the second
/// level, so a two-level page has no crumbs. 14 pt fg-3 links with chevrons; the last crumb is the current level,
/// fg2, not clickable.
public struct Breadcrumbs: View {
    private let crumbs: [Crumb]
    private let onCrumb: (Crumb) -> Void
    @Environment(\.umbra) private var theme

    public init(_ crumbs: [Crumb], onCrumb: @escaping (Crumb) -> Void) {
        self.crumbs = crumbs
        self.onCrumb = onCrumb
    }

    public var body: some View {
        let p = theme.palette
        HStack(spacing: 6) {
            ForEach(Array(crumbs.enumerated()), id: \.element.id) { index, crumb in
                if index < crumbs.count - 1 {
                    Button(crumb.title) { onCrumb(crumb) }
                        .buttonStyle(.plain)
                        .foregroundStyle(p.fg3)
                    Image(systemName: "chevron.right")
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(p.fg3)
                        .frame(width: 14, height: 14)
                } else {
                    Text(crumb.title)
                        .foregroundStyle(p.fg2)
                        .accessibilityAddTraits(.isHeader)
                }
            }
        }
        .font(.system(size: 14))
        .lineLimit(1)
        .padding(.top, 2)
        .padding(.bottom, 6)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Шлях")
    }
}
