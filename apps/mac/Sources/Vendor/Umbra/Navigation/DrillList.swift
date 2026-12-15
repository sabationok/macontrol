import SwiftUI

/// One entry of a `DrillList`: a title, an optional hint under it and an optional status badge on the right.
public struct DrillListItem: Identifiable, Hashable {
    public var id: String
    public var title: String
    public var subtitle: String?
    public var status: TreeStatus?

    public init(id: String, title: String, subtitle: String? = nil, status: TreeStatus? = nil) {
        self.id = id
        self.title = title
        self.subtitle = subtitle
        self.status = status
    }
}

/// @ui DrillList — a list whose row opens its own content in place, with a back button.
/// @spec items: [DrillListItem]; `open` is the id shown first (nil: the list); the caller's `content(id)` draws the
///       opened item under a header with a back chevron and the item's title. The open item is view state kept here;
///       it sends nothing and decides nothing. No animation, no search, no nesting of lists in the header.
/// @keywords drill, drill down, list detail, back, navigation in place, список, перехід усередину
public struct DrillList<Content: View>: View {
    private let items: [DrillListItem]
    private let content: (String) -> Content
    @State private var selected: String?
    @Environment(\.umbra) private var theme

    public init(items: [DrillListItem], open: String? = nil, @ViewBuilder content: @escaping (String) -> Content) {
        self.items = items
        self.content = content
        _selected = State(initialValue: open)
    }

    public var body: some View {
        let p = theme.palette
        if let id = selected, let item = items.first(where: { $0.id == id }) {
            Divided {
                HStack(spacing: 6) {
                    IconButton("chevron.left", label: "Назад") { selected = nil }
                    Text(item.title)
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(p.fg)
                        .lineLimit(1)
                    Spacer(minLength: 0)
                    if let status = item.status { Badge(status.label, tone: status.tone) }
                }
                .padding(.horizontal, 8)
                .padding(.vertical, 6)
                content(id)
            }
        } else {
            Divided {
                ForEach(items) { item in
                    Button { selected = item.id } label: {
                        Row(item.title, hint: item.subtitle) {
                            HStack(spacing: 8) {
                                if let status = item.status { Badge(status.label, tone: status.tone) }
                                Image(systemName: "chevron.right")
                                    .font(.system(size: 10, weight: .semibold))
                                    .foregroundStyle(p.fg3)
                            }
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}
