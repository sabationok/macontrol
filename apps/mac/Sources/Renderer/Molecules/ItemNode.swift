import SwiftUI

/* ---------- item ---------- */

/// `.u-item`: head (icon, title, badge, badges side by side, control, one action or the menu), tags, `CopyValue`, comment.
/// `open`: a chevron at the end and a click on the card opens that page, when this client has it.
struct ItemNode: View {
    let node: UiItem
    let send: SendEvent
    @Environment(\.sduiOpen) private var opener
    @EnvironmentObject private var runner: RunAction

    var body: some View {
        let page = node.open.flatMap { opener.can($0) ? $0 : nil }
        let row = Item(node.title, symbol: node.icon?.symbol, tone: node.icon?.tone.umbra, subtitle: node.subtitle, copy: node.copy?.value,
                  copyCaption: node.copy?.label, comment: node.comment) {
            ForEach(Array((node.tags ?? []).enumerated()), id: \.offset) { Chip($0.element.label, tone: $0.element.tone?.umbra) }
        } trailing: {
            if let s = node.status { Badge(s.label, tone: s.tone.umbra) }
            if let badges = node.badges, !badges.isEmpty { ItemBadges(badges.map { ($0.label, $0.tone.umbra) }) }
            if let control = node.control { ControlView(id: node.id, control: control, label: node.title, send: send) }
            ForEach(node.tools ?? []) { ItemToolButton(tool: $0) }
            if let gear = node.gear {
                IconButton("gearshape", label: gear.label) { runner.run(fromMenuItem(gear), send: send) }
                    .disabled(gear.disabled ?? false)
            }
            if let actions = node.actions, !actions.isEmpty { SectionActions(actions: actions, send: send) }
            if page != nil { Image(systemName: "chevron.right").font(.system(size: 10, weight: .semibold)).foregroundStyle(.tertiary) }
        }
        Group {
            if let meter = node.meter {
                VStack(spacing: 0) {
                    row
                    ProgressNode(node: UiProgress(id: node.id, label: meter.label ?? "", value: meter.value,
                                                  max: meter.max, warnAt: meter.warnAt, alertAt: meter.alertAt))
                        .accessibilityLabel(meter.label ?? node.title)
                }
            } else {
                row
            }
        }
        .contentShape(Rectangle())
        .onTapGesture { if let page { opener.open(page) } }
    }
}
