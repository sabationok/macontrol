import SwiftUI

/// Top-level nodes of a page: sections and notices as they are, page tabs over their own page nodes, anything else
/// in its own panel. 18 pt between blocks (`.s-content` gap).
struct PageNodes: View {
    let nodes: [UiNode]
    let send: SendEvent
    var pageId: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            ForEach(Array(nodes.enumerated()), id: \.element.id) { index, node in
                NodeGate(node: node, send: send) { node, send in
                    switch node {
                    case .section:
                        // A section does not fade itself: its head, panel rows and footer follow one by one.
                        NodeContent(node: node, send: send).staggerBlock(index)
                    case .notice:
                        NodeContent(node: node, send: send)
                    case .tabs(let id, let tabs, let value, let setting, let marked):
                        // Page-level tabs (stats period): each section of the tab is its own block, not one panel.
                        TabsNode(tabs: tabs, value: value, setting: setting, marked: marked, send: send, page: true,
                                 periodPageId: id == "period" && setting == nil ? pageId : nil)
                    default:
                        Panel { NodeContent(node: node, send: send) }
                    }
                }
                .modifier(StaggerPart(block: node.fadesAsBlock ? index : nil, row: 0))
            }
        }
    }
}
