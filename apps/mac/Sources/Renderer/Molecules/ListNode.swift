import SwiftUI

/// `ListNode`: `.u-list-row`s with a hairline between them, or the empty state. Two or more `sorts`: a segmented
/// «порядок» over the rows (the first one at start, the choice is this client's). A row with `open` gets a chevron and
/// opens its page when this client has it.
struct ListNode: View {
    let node: UiList
    @State private var sortId: String?
    @Environment(\.sduiOpen) private var opener

    private var sorts: [UiItems.Sort] { node.sorts ?? [] }
    private var sort: UiItems.Sort? { sorts.first { $0.id == sortId } ?? sorts.first }
    private var items: [UiListItem] { sort.map { sortRecords(node.items, by: $0) } ?? node.items }

    var body: some View {
        if node.items.isEmpty {
            EmptyState(node.empty ?? "Поки порожньо", symbol: "tray")
        } else {
            Divided {
                if sorts.count > 1 {
                    SortPicker(sorts: sorts, selection: Binding(get: { sort?.id ?? "" }, set: { sortId = $0 }))
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                }
                ForEach(items) { item in
                    let page = item.open.flatMap { opener.can($0) ? $0 : nil }
                    ListRow(item.chip.map { "\(item.label) · \($0)" } ?? item.label, subtitle: item.hint,
                            dot: item.tone.flatMap(Tone.init(rawValue:)), share: item.share) {
                        HStack(spacing: 8) {
                            Text(item.value ?? "").font(.system(size: 11).monospacedDigit()).foregroundStyle(.secondary)
                            if page != nil { Image(systemName: "chevron.right").font(.system(size: 10, weight: .semibold)).foregroundStyle(.tertiary) }
                        }
                    }
                    .contentShape(Rectangle())
                    .onTapGesture { if let page { opener.open(page) } }
                }
            }
        }
    }
}
