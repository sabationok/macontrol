import SwiftUI

/// `.u-section`: head (title, status badge, actions), then a summary as tiles or one panel holding every child,
/// then the footer. A nested section gets 12 pt padding, a nested notice 10 pt.
/// `locked` (already matched against the state by `renderNodes`): the hint first, the content disabled — Umbra's
/// controls grey themselves when disabled.
/// `collapsible`: an Umbra `Accordion` (title in its head, folded unless `expanded`), locked the same way.
struct SectionNode: View {
    let node: UiSection
    let send: SendEvent

    private var tiles: [UiNode]? {
        guard node.kind == "summary" else { return nil }
        let rows = node.children.compactMap { if case .row = $0.content { $0 } else { nil } }
        return rows.count == node.children.count ? rows : nil
    }

    private var hasHead: Bool { node.title != nil || node.status != nil || !(node.actions ?? []).isEmpty }

    var body: some View {
        if let modal = node.modal {
            ModalSection(node: node, open: modal.open, send: send)
        } else if let collapsible = node.collapsible {
            Section(nil, footer: node.footer) {
                Accordion(node.title ?? "", expanded: collapsible.expanded ?? false, locked: node.locked?.hint) {
                    ForEach(node.children) { child in
                        switch child.content {
                        case .section: NodeView(node: child, send: send).padding(12)
                        case .notice: NodeView(node: child, send: send).padding(10)
                        default: NodeView(node: child, send: send)
                        }
                    }
                }
            }
        } else if hasHead {
            Section(node.title, footer: node.footer) { content } trailing: {
                HStack(spacing: 8) {
                    if let s = node.status { Badge(s.label, tone: s.tone.umbra) }
                    if let actions = node.actions, !actions.isEmpty { SectionActions(actions: actions, send: send) }
                }
            }
        } else {
            Section(nil, footer: node.footer) { content }
        }
    }

    @ViewBuilder
    private var content: some View {
        if let locked = node.locked {
            VStack(alignment: .leading, spacing: 8) {
                Note(locked.hint)
                inner.disabled(true)
            }
        } else {
            inner
        }
    }

    @ViewBuilder
    private var inner: some View {
        if let tiles {
            Tiles {
                ForEach(tiles) { child in
                    NodeGate(node: child, send: send) { node, _ in
                        if case .row(let row) = node { TileNode(node: row) }
                    }
                }
            }
        } else if !node.children.isEmpty {
            // As on the web (`SectionBlocks`): a list node is its own block, the other neighbours share one Panel, the section's card.
            // A `tabs` node is no block: its switch is the card's first row and the active tab's children are rows of the same card.
            VStack(alignment: .leading, spacing: 12) {
                ForEach(blocks, id: \.first!.id) { block in
                    if SectionNode.isList(block[0]) {
                        NodeView(node: block[0], send: send)
                    } else {
                        Panel { ForEach(block) { child in padded(child) } }
                            .environment(\.sduiInSectionCard, true)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func padded(_ child: UiNode) -> some View {
        switch child.content {
        // A modal section is a plain row of the card: no inset.
        case .section(let nested) where nested.modal != nil: NodeView(node: child, send: send)
        case .section: NodeView(node: child, send: send).padding(12)
        case .notice: NodeView(node: child, send: send).padding(10)
        // `.u-block`: the web block (a json viewer is one) keeps 14 / 12 pt inside the panel.
        case .json: NodeView(node: child, send: send).padding(.horizontal, 14).padding(.vertical, 12)
        default: NodeView(node: child, send: send)
        }
    }

    private var blocks: [[UiNode]] {
        var out: [[UiNode]] = []
        for child in node.children {
            if let last = out.last, !SectionNode.isList(child), !SectionNode.isList(last[0]) { out[out.count - 1].append(child) }
            else { out.append([child]) }
        }
        return out
    }

    static func isList(_ node: UiNode) -> Bool {
        switch node.content {
        case .masterDetail, .items, .list: true
        default: false
        }
    }
}
