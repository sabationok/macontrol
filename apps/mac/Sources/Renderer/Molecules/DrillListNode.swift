import SwiftUI

/// `DrillListNode` → `DrillList`: rows open their content in place; `open` is the item to start from. The opened
/// item lives in the component (view state), the children are drawn after a hairline under its header.
struct DrillListNode: View {
    let node: UiDrillList
    let send: SendEvent

    var body: some View {
        let items = node.items.map {
            DrillListItem(id: $0.id, title: $0.title, subtitle: $0.subtitle,
                          status: $0.end.map { TreeStatus($0.label, tone: $0.tone.umbra) })
        }
        DrillList(items: items, open: node.open) { id in
            Divided {
                ForEach(node.items.first(where: { $0.id == id })?.children ?? []) { NodeView(node: $0, send: send) }
            }
        }
    }
}
