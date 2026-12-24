import SwiftUI

/// Port of `web/src/sdui/node-view.tsx`: one view per node, same names, same layout inside, drawn only with
/// swift-umbra-lib components. Order follows the web file: time, dispatcher, section, rows & controls, chart, item,
/// notice / qr.

/* ---------- dispatcher ---------- */

struct NodeView: View {
    let node: UiNode
    let send: SendEvent
    var body: some View {
        NodeGate(node: node, send: send) { node, send in
            NodeContent(node: node, send: send)
        }
    }
}

struct NodeContent: View {
    let node: UiNode
    let send: SendEvent
    @Environment(\.sduiSkeleton) private var skeleton

    var body: some View {
        switch node {
        case .section(let s): SectionNode(node: s, send: send)
        case .row(let r): RowNode(node: r, send: send)
        case .status(let s): StatusNode(node: s)
        case .toggle(let id, let label, let hint, let icon, let setting, let value, let disabled):
            SettingSwitchNode(id: id, label: label, hint: hint, icon: icon, setting: setting, value: value,
                              disabled: disabled, send: send)
        case .select(let id, let label, let hint, let icon, let setting, let value, let options, let custom, let disabled):
            SettingSelectNode(id: id, label: label, hint: hint, icon: icon, setting: setting, value: value,
                              options: options, custom: custom, disabled: disabled, send: send)
        case .buttons(_, let buttons): ButtonsNode(buttons: buttons, send: send)
        case .list(let list): ListNode(node: list)
        // `<p class="u-section-foot" style="padding: 12px 14px">`
        case .text(_, let text, let tone): Note(text, tone: tone?.umbra)
        case .tabs(_, let tabs, let value, let setting, let marked):
            TabsNode(tabs: tabs, value: value, setting: setting, marked: marked, send: send, page: false)
        case .timer(let t): TimerNode(node: t)
        case .chart(let c):
            if skeleton { ChartSkeleton(c.title) } else { ChartNode(node: c).equatable() }
        case .item(let i): ItemNode(node: i, send: send)
        case .items(let i): ItemsNode(node: i, send: send)
        case .notice(let n): NoticeNode(node: n, send: send)
        // `.u-sep`, padding 10 14
        case .separator(_, let word): Separator(word)
        case .qr(_, let value, let imageUrl, _): QrNode(value: value, imageUrl: imageUrl)
        case .input(let i): InputNode(node: i, send: send)
        case .progress(let p): ProgressNode(node: p, send: send)
        case .json(let j): JsonNode(node: j)
        case .masterDetail(let m): MasterDetailNode(node: m)
        case .picker(let p): PickerNode(node: p, send: send)
        case .drillList(let d): DrillListNode(node: d, send: send)
        case .donut(let d): DonutNode(node: d)
        case .conditional: EmptyView() // Unwrapped by NodeGate.
        case .unknown(let id): UnknownNode(id: id)
        }
    }
}

extension UiNode {
    /// Everything but a section fades whole; a section hands its block to its head, rows and footer.
    var fadesAsBlock: Bool { if case .section = content { false } else { true } }
}
