import SwiftUI

/// Port of `web/src/sdui/node-view.tsx`: one view per node, same names, same layout inside, drawn only with
/// swift-umbra-lib components. Order follows the web file: time, dispatcher, section, rows & controls, chart, item,
/// notice / qr.

typealias SendEvent = (UiEvent) -> Void

/* ---------- time ---------- */

/// `remaining`: H:MM:SS until `until`, nil when it has passed.
func remaining(_ until: Date?, _ now: Date) -> String? {
    guard let until else { return nil }
    return clock(Int(until.timeIntervalSince(now)))
}

/// H:MM:SS of a positive number of seconds, nil otherwise.
func clock(_ seconds: Int) -> String? {
    guard seconds > 0 else { return nil }
    return String(format: "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60)
}

/// `useNow`: redraws every `interval` seconds while `active` and the window is on screen, like the web hook's
/// interval. A hidden, minimized or covered window stops the clock (swiftui skill, rule 8); it catches up on the next
/// tick when shown. Out of focus (the app is not active or the window is not key, owner 2026-12-10: a window off to the
/// side with the glass at zero opacity kept animating) the clock still ticks at most once a second, but `motion` is off:
/// the flip and wheel digits jump without their animation. Full motion comes back with the focus.
struct Ticking<Content: View>: View {
    let active: Bool
    var interval: TimeInterval = 1
    @ViewBuilder let content: (Date) -> Content
    @State private var visible = true
    @Environment(\.controlActiveState) private var activeState

    var body: some View {
        // One TimelineView whose schedule pauses, not an `if` between a TimelineView and a plain view: a branch swap
        // gives the content a new identity, so every return to the window (occlusion → visible) rebuilt it and the
        // page blinked once.
        // Rows without a countdown get no timeline and no probe: a page is mostly such rows, and each probe's state
        // flipped on every return to the window.
        if active {
            TimelineView(.periodic(from: .now, by: interval).paused(!visible)) { ctx in content(ctx.date) }
                .environment(\.sduiMotion, visible && activeState == .key)
                .onWindowVisibility { visible = $0 }
        } else {
            content(.now)
        }
    }
}

private struct PausableSchedule: TimelineSchedule {
    let base: PeriodicTimelineSchedule
    let paused: Bool

    func entries(from startDate: Date, mode: TimelineScheduleMode) -> AnyIterator<Date> {
        if paused { return AnyIterator([startDate].makeIterator()) }
        var inner = base.entries(from: startDate, mode: mode).makeIterator()
        return AnyIterator { inner.next() }
    }
}

private extension PeriodicTimelineSchedule {
    /// One entry and no more while paused; the periodic schedule again once resumed.
    func paused(_ paused: Bool) -> PausableSchedule { PausableSchedule(base: self, paused: paused) }
}

/// False while the timer's window is out of focus or hidden: animated digits change without their motion.
private struct SduiMotionKey: EnvironmentKey { static let defaultValue = true }

extension EnvironmentValues {
    var sduiMotion: Bool {
        get { self[SduiMotionKey.self] }
        set { self[SduiMotionKey.self] = newValue }
    }
}

/* ---------- dispatcher ---------- */

struct NodeView: View {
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
        case .select(let id, let label, let hint, let icon, let setting, let value, let options, let disabled):
            SettingSelectNode(id: id, label: label, hint: hint, icon: icon, setting: setting, value: value,
                              options: options, disabled: disabled, send: send)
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
        case .progress(let p): ProgressNode(node: p)
        case .json(let j): JsonNode(node: j)
        case .masterDetail(let m): MasterDetailNode(node: m)
        case .picker(let p): PickerNode(node: p, send: send)
        case .drillList(let d): DrillListNode(node: d, send: send)
        case .donut(let d): DonutNode(node: d)
        case .unknown(let id): UnknownNode(id: id)
        }
    }
}

private extension UiNode {
    /// Everything but a section fades whole; a section hands its block to its head, rows and footer.
    var fadesAsBlock: Bool { if case .section = self { false } else { true } }
}

/// Top-level nodes of a page: sections and notices as they are, page tabs over their own page nodes, anything else
/// in its own panel. 18 pt between blocks (`.s-content` gap).
struct PageNodes: View {
    let nodes: [UiNode]
    let send: SendEvent
    var pageId: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            ForEach(Array(nodes.enumerated()), id: \.element.id) { index, node in
                Group {
                    switch node {
                    case .section:
                        // A section does not fade itself: its head, panel rows and footer follow one by one.
                        NodeView(node: node, send: send).staggerBlock(index)
                    case .notice:
                        NodeView(node: node, send: send)
                    case .tabs(let id, let tabs, let value, let setting, let marked):
                        // Page-level tabs (stats period): each section of the tab is its own block, not one panel.
                        TabsNode(tabs: tabs, value: value, setting: setting, marked: marked, send: send, page: true,
                                 periodPageId: id == "period" && setting == nil ? pageId : nil)
                    default:
                        Panel { NodeView(node: node, send: send) }
                    }
                }
                .modifier(StaggerPart(block: node.fadesAsBlock ? index : nil, row: 0))
            }
        }
    }
}

/* ---------- section ---------- */

/// One action: a small button; two or more: `MenuOf`. The server already resolved the list by state; `scope: mac`
/// items are active here (the Mac is that scope).
struct SectionActions: View {
    let actions: [UiMenuItem]
    let send: SendEvent
    @EnvironmentObject private var runner: RunAction

    var body: some View {
        if actions.count == 1, let first = actions.first {
            Button(first.label) { runner.run(fromMenuItem(first), send: send) }
                .buttonStyle(.umbra(first.variant.umbra, size: .small))
                .disabled(first.disabled ?? false)
                .help(first.hint ?? "")
        } else if !actions.isEmpty {
            MenuOf(items: actions, send: send)
        }
    }
}

/// `MenuOf`: the «⋯» menu (`DotMenu`).
struct MenuOf: View {
    let items: [UiMenuItem]
    let send: SendEvent
    @EnvironmentObject private var runner: RunAction

    var body: some View {
        MenuButton(items.map { item in
            MenuEntry(id: item.id, title: item.label, symbol: item.icon?.symbol, variant: item.variant.umbra,
                           hint: item.hint, disabled: item.disabled ?? false) { runner.run(fromMenuItem(item), send: send) }
        })
    }
}

/// `.u-section`: head (title, status badge, actions), then a summary as tiles or one panel holding every child,
/// then the footer. A nested section gets 12 pt padding, a nested notice 10 pt.
/// `locked` (already matched against the state by `renderNodes`): the hint first, the content disabled — Umbra's
/// controls grey themselves when disabled.
/// `collapsible`: an Umbra `Accordion` (title in its head, folded unless `expanded`), locked the same way.
struct SectionNode: View {
    let node: UiSection
    let send: SendEvent

    private var tiles: [UiRow]? {
        guard node.kind == "summary" else { return nil }
        let rows = node.children.compactMap { if case .row(let r) = $0 { r } else { nil } }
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
                        switch child {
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
            Tiles { ForEach(tiles, id: \.id) { TileNode(node: $0) } }
        } else if !node.children.isEmpty {
            Panel {
                ForEach(node.children) { child in
                    switch child {
                    case .section: NodeView(node: child, send: send).padding(12)
                    case .notice: NodeView(node: child, send: send).padding(10)
                    default: NodeView(node: child, send: send)
                    }
                }
            }
        }
    }
}

/// `SectionBody` with `modal`: the head (title, badge, actions) and a button `open`; the content opens in a sheet over
/// the window, with «Готово». `locked` shows its hint under the head and greys the content in the sheet.
struct ModalSection: View {
    let node: UiSection
    let open: String
    let send: SendEvent
    @State private var shown = false
    /// The session draft when the modal opened: «Скасувати» and Escape put it back, «Готово» keeps the choices.
    @State private var opened: SessionDraft.Snapshot?
    @ObservedObject private var draft = SessionDraft.shared
    @EnvironmentObject private var runner: RunAction
    @Environment(\.umbra) private var theme

    /// The same section without its head and without the modal: what the sheet shows.
    private var inner: UiSection {
        var copy = node
        copy.modal = nil
        copy.collapsible = nil
        copy.title = nil
        copy.status = nil
        copy.badge = nil
        copy.actions = nil
        copy.footer = nil
        return copy
    }

    var body: some View {
        Section(node.title, footer: node.footer) {
            if let hint = node.locked?.hint { Note(hint) }
        } trailing: {
            HStack(spacing: 8) {
                if let s = node.status { Badge(s.label, tone: s.tone.umbra) }
                if let actions = node.actions, !actions.isEmpty { SectionActions(actions: actions, send: send) }
                Button(open) {
                    opened = SessionDraft.shared.snapshot()
                    shown = true
                }
                .buttonStyle(.umbra(size: .small))
            }
        }
        .sheet(isPresented: $shown) {
            // Zones (owner, 2026-12-10): header with the title and the server's badge, the rows (sized to them, up to
            // 560 pt, then they scroll), footer «Скасувати» | «Готово».
            // «Скасувати», Escape and close share one path; with unsaved choices it asks first (owner, 2026-12-10).
            Modal(node.title ?? open, width: 520, cancel: "Скасувати", confirmDiscard: true,
                  dirty: opened.map(draft.differs(from:)) ?? false, onClose: cancel) {
                if let badge = node.badge { Badge(badge.label, tone: badge.tone.umbra) }
            } content: {
                SectionNode(node: inner, send: send)
            } actions: {
                Button("Готово") { shown = false }.buttonStyle(.umbra(.accent))
            }
            .background(theme.palette.surface1)
            .environment(\.umbra, theme)
            .environmentObject(runner)
            // A confirm or a form from an action inside the sheet shows here, over the sheet, not behind it.
            .environment(\.runActionNested, true)
            .runActionDialog(runner)
        }
        .onChange(of: shown) { runner.sheet(opened: $0) }
        .onDisappear { if shown { runner.sheet(opened: false) } }
    }

    private func cancel() {
        if let opened { SessionDraft.shared.reset(opened) }
        shown = false
    }
}

/// `TileNode`: label (with the unit next to it), big number and, when the server gave one, the change against the
/// previous period.
struct TileNode: View {
    let node: UiRow

    var body: some View {
        Tile(value: node.value ?? "—", label: node.label, compare: node.compare.map {
            Compare(deltaPct: $0.deltaPct, previous: $0.previous, goodWhen: $0.goodWhen.map { $0 == .up ? .up : .down })
        }, unit: node.unit)
    }
}

/* ---------- rows & controls ---------- */

struct ControlView: View {
    let id: String
    let control: UiControl
    let label: String
    let send: SendEvent
    @EnvironmentObject private var runner: RunAction
    /// Rows of the session (`target: .session`): the pick stays here until «Старт», no request and no pending.
    @ObservedObject private var draft = SessionDraft.shared

    var body: some View {
        switch control {
        case .toggle(let value, let disabled, let setting, let on, let off):
            let shown: Bool = {
                if let setting, case .bool(let picked)? = draft.value(setting) { return picked }
                return value
            }()
            Toggle(label, isOn: Binding(get: { shown }, set: { next in
                if let setting, SessionDraft.holds(setting) { draft.set(setting, .bool(next)) }
                else if let setting { send(.setting(setting, .bool(next))) }
                else if let action = next ? on : off { send(.action(action)) }
            })).toggleStyle(.umbra).labelsHidden().disabled(disabled)
        case .select(let value, let options, let disabled, let setting, _, let menu) where SessionDraft.holds(setting):
            let ref = setting!
            let shown: String = { if case .string(let picked)? = draft.value(ref) { return picked }; return value }()
            Select(label, selection: Binding(get: { shown }, set: { draft.set(ref, .string($0)) }),
                   options: options.map { Option($0.value, $0.label, disabled: $0.disabled ?? false) },
                   style: menu ? .menu : .list)
            .disabled(disabled)
        case .select(let value, let options, let disabled, let setting, let action, let menu):
            PendingSelect(label: label, value: value, options: options, disabled: disabled, menu: menu) { next in
                if let setting { send(.setting(setting, .string(next))) }
                else if var action {
                    action.params = (action.params ?? [:]).merging(["value": .string(next)]) { $1 }
                    send(.action(action))
                }
            }
        case .slider(let value, let min, let max, let step, let disabled, let action):
            SliderControl(label: label, value: value, range: min...max, step: step, action: action, send: send)
                .disabled(disabled)
        case .button(let button):
            Button(button.label) { runner.run(fromButton(button), send: send) }
                .buttonStyle(.umbra(button.variant.umbra, size: .small))
                .disabled(button.disabled ?? false)
        }
    }
}

/// `Slider` + `.u-row-value` (34 pt): keeps the dragged value locally, sends it on release.
struct SliderControl: View {
    let label: String
    let range: ClosedRange<Double>
    let step: Double?
    let action: UiAction
    let send: SendEvent
    @State private var value: Double

    init(label: String, value: Double, range: ClosedRange<Double>, step: Double?, action: UiAction, send: @escaping SendEvent) {
        self.label = label
        self.range = range
        self.step = step
        self.action = action
        self.send = send
        _value = State(initialValue: value)
    }

    var body: some View {
        Slider(label, value: $value, in: range, step: step, showsValue: true) { v in
            var a = action
            a.params = (a.params ?? [:]).merging(["value": .number(v)]) { $1 }
            send(.action(a))
        }
        .frame(width: 160 + 10 + 34)
    }
}

/// `.u-row`: icon, label over the hint (dot + hint · countdown), then the control, or the value when there is none.
struct RowNode: View {
    let node: UiRow
    let send: SendEvent

    var body: some View {
        Ticking(active: node.countdownTo != nil) { now in
            let hint = [node.hint, remaining(node.countdownTo, now)].compactMap { $0 }.filter { !$0.isEmpty }
                .joined(separator: " · ")
            Row(node.label, hint: hint.isEmpty ? nil : hint, value: node.control == nil ? node.value : nil,
                     symbol: node.icon?.symbol, tone: node.icon?.tone.umbra, prominent: node.prominent ?? false,
                     // A setting row is as tall with the default's caption as without it (owner, 2026-12-10).
                     reserveHint: node.control?.setting != nil) {
                HStack(spacing: 10) {
                    if let dot = node.dot { Dot(dot.tone.umbra) }
                    if let control = node.control { ControlView(id: node.id, control: control, label: node.label, send: send) }
                }
            }
        }
    }
}

/// `StatusNode`: a prominent row in the node's tone; the countdown (or value) on the right.
struct StatusNode: View {
    let node: UiStatus

    var body: some View {
        Ticking(active: node.countdownTo != nil) { now in
            Row(node.label, hint: node.hint, value: remaining(node.countdownTo, now) ?? node.value,
                     symbol: node.icon?.symbol, tone: node.icon?.tone.umbra ?? node.tone.umbra, prominent: true) {
                if node.icon == nil { Dot(node.tone.umbra) }
            }
        }
    }
}

/// `SettingSwitchNode`: a `switch` node is a row with a switch control bound to the setting.
struct SettingSwitchNode: View {
    let id: String, label: String, hint: String?, icon: UiIcon?, setting: UiSettingRef, value: Bool, disabled: Bool
    let send: SendEvent

    var body: some View {
        RowNode(node: UiRow(id: id, label: label, hint: hint, icon: icon,
                            control: .toggle(value: value, disabled: disabled, setting: setting, on: nil, off: nil)),
                send: send)
    }
}

/// A select that shows the picked value at once and stays dimmed (pending) until the server's state carries it,
/// or for at most 5 s; the value itself always comes from the server.
struct PendingSelect: View {
    let label: String, value: String, options: [UiOption], disabled: Bool, menu: Bool
    let change: (String) -> Void
    @State private var pending: String?

    var body: some View {
        Select(label, selection: Binding(get: { pending ?? value }, set: { next in
            guard next != value else { return }
            pending = next
            change(next)
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { if pending == next { pending = nil } }
        }), options: options.map { Option($0.value, $0.label, disabled: $0.disabled ?? false) },
           style: menu ? .menu : .list)
        .opacity(pending == nil ? 1 : 0.5)
        .disabled(disabled || pending != nil)
        .onChange(of: value) { _, next in if next == pending { pending = nil } }
    }
}

/// `SettingSelectNode`: a `select` node is a row with a select control bound to the setting.
struct SettingSelectNode: View {
    let id: String, label: String, hint: String?, icon: UiIcon?, setting: UiSettingRef, value: String
    let options: [UiOption], disabled: Bool
    let send: SendEvent

    var body: some View {
        RowNode(node: UiRow(id: id, label: label, hint: hint, icon: icon,
                            control: .select(value: value, options: options, disabled: disabled, setting: setting,
                                             action: nil, menu: false)),
                send: send)
    }
}

/// `ButtonsNode`: `grid-template-columns: repeat(auto-fit, minmax(120px, 1fr))`, gap 8, padding 12 — full-width
/// buttons that wrap to the next line when there is no room.
struct ButtonsNode: View {
    let buttons: [UiButton]
    let send: SendEvent
    @EnvironmentObject private var runner: RunAction

    var body: some View {
        FitGrid(minimum: 120, spacing: 8) {
            ForEach(buttons) { button in
                Button { runner.run(fromButton(button), send: send) } label: {
                    Text(button.label).frame(maxWidth: .infinity)
                }
                .buttonStyle(.umbra(button.variant.umbra))
                .disabled(button.disabled ?? false)
            }
        }
        .padding(12)
    }
}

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

/// «Порядок» of a list: a segmented control up to five options, a select above that.
struct SortPicker: View {
    let sorts: [UiItems.Sort]
    @Binding var selection: String

    var body: some View {
        // One clear control (owner, 2026-12-10), as `SortSelect` on the web: «Порядок» and each option with its
        // direction, ↓ for descending.
        let options = sorts.enumerated().map { Option($1.id ?? String($0), "\($1.label ?? $1.by) \($1.order == "desc" ? "↓" : "↑")") }
        Select("Порядок", selection: $selection, options: options, style: .menu).fixedSize()
    }
}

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

/// `DonutNode` → `Donut`. A slice with `open` is a legend button only when this client has that page (`sduiOpen.can`).
struct DonutNode: View {
    let node: UiDonut
    @Environment(\.sduiOpen) private var opener

    var body: some View {
        let slices = node.slices.map { slice in
            DonutSlice(id: slice.id, label: slice.label, value: slice.value, valueLabel: slice.valueLabel,
                       tone: slice.tone.umbra, hint: slice.hint, opens: slice.open.map(opener.can) ?? false)
        }
        Donut(slices: slices, total: node.total, center: node.center, caption: node.caption,
              restLabel: node.restLabel, restValueLabel: node.restValueLabel) { id in
            if let page = node.slices.first(where: { $0.id == id })?.open { opener.open(page) }
        }
    }
}

/// Opens a page of the route index from a list row or an item card (`open`). `can` — the page is on this client;
/// pages of another scope (web-only templates) are not, and their rows stay plain.
struct SduiOpen {
    var can: (String) -> Bool = { _ in false }
    var open: (String) -> Void = { _ in }
}

private struct SduiOpenKey: EnvironmentKey { static let defaultValue = SduiOpen() }

extension EnvironmentValues {
    var sduiOpen: SduiOpen {
        get { self[SduiOpenKey.self] }
        set { self[SduiOpenKey.self] = newValue }
    }
}

/// `TabsNode`: always a segmented control (modes inside a page). In a panel: centred, 12 pt padding, the active
/// tab's children each after a hairline. On the page: `.u-page-tabs` over the tab's `PageNodes`.
struct TabsNode: View {
    let tabs: [UiTab]
    let setting: UiSettingRef?
    let marked: String?
    let send: SendEvent
    let page: Bool
    private let periodKey: String?
    /// The segment the thumb shows and whose content is drawn: set at once, the thumb animates.
    @State private var value: String
    /// The tab whose charts are built. Lags `value` by one frame: on the first frame the new tab draws its sections
    /// with `ChartSkeleton` in place of the charts, so the switch never waits for the chart build.
    @State private var built: String

    init(tabs: [UiTab], value: String?, setting: UiSettingRef?, marked: String? = nil, send: @escaping SendEvent, page: Bool, periodPageId: String? = nil) {
        self.tabs = tabs
        self.setting = setting
        self.marked = marked
        self.send = send
        self.page = page
        let key = periodPageId.map { "stats.period.\($0)" }
        periodKey = key
        let saved = key.flatMap { UserDefaults.standard.string(forKey: $0) }
        let initial = tabs.first { $0.id == saved }?.id ?? value ?? tabs.first?.id ?? ""
        _value = State(initialValue: initial)
        _built = State(initialValue: initial)
    }

    private var active: UiTab? { tabs.first { $0.id == value } ?? tabs.first }
    private var pending: Bool { value != built }

    private func select(_ next: String) {
        show(next)
        if let periodKey { UserDefaults.standard.set(next, forKey: periodKey) }
        if let setting { send(.setting(setting, .string(next))) }
    }

    /// Thumb and sections now, charts on the next frame. Only the thumb animates: the content swaps without a
    /// transaction animation (Charts would otherwise morph every bar from the old tab to the new one). Local only (`--perf` switches through here, it never sends).
    private func show(_ next: String) {
        withAnimation(.snappy(duration: 0.18)) { value = next }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0 / 60) { if value == next { built = next } }
    }

    private var segmented: some View {
        Segmented(selection: Binding(get: { tabs.contains { $0.id == value } ? value : tabs.first?.id ?? "" },
                                          set: select),
                       options: tabs.map { Option($0.id, $0.label) }, marked: marked)
        .fixedSize()
        .frame(maxWidth: .infinity)
    }

    var body: some View {
        if page {
            VStack(alignment: .leading, spacing: 18) {
                segmented
                PageNodes(nodes: active?.children ?? [], send: send)
                    .environment(\.sduiSkeleton, pending)
                    .transaction { $0.animation = nil }
            }
            .onReceive(NotificationCenter.default.publisher(for: PerfProbe.tabSwitch)) { note in
                if let next = note.object as? String, tabs.contains(where: { $0.id == next }) { show(next) }
            }
        } else {
            Divided {
                segmented.padding(12)
                ForEach(active?.children ?? []) { NodeView(node: $0, send: send) }
                    .environment(\.sduiSkeleton, pending)
                    .transaction { $0.animation = nil }
            }
        }
    }
}

/// `.u-big`: countdown (or value), a progress bar while it runs, the caption. The colour goes from green to red by
/// the share of time left (`color-mix(ok, danger)`); without a countdown it is the node's tone.
/// The timer: picks nothing itself. `TimerModel.make` computes what to draw from the resolved source, the session
/// draft (the duration row before «Старт») and the clock; this view renders it and runs the sound toy.
struct TimerNode: View {
    let node: UiTimer
    @Environment(\.controlActiveState) private var activeState
    @ObservedObject private var draft = SessionDraft.shared
    @ObservedObject private var clock = ServerClock.shared
    @AppStorage(TimerPrefs.styleKey) private var style = TimerPrefs.initialStyle
    @AppStorage(TimerPrefs.soundKey) private var sound = TimerSoundKind.off
    @AppStorage(TimerPrefs.secondsKey) private var seconds = 30
    @AppStorage(TimerPrefs.volumeKey) private var volume = 45.0
    /// The sound toy: hover or click starts `seconds` of ticking, another click stops it.
    @State private var listenUntil: Date?

    var body: some View {
        let schedule = TimerModel.schedule(node)
        let picked = node.source?.draft.flatMap { draft.value($0) }
        Ticking(active: schedule.active, interval: schedule.interval) { now in
            let model = TimerModel.make(node, draft: picked, now: clock.now(now)).noted(schedule.active ? clock.note : nil)
            TimerView(model: model, style: style, listening: listening(now), reserve: node.sources?.isEmpty == false)
                .contentShape(Rectangle())
                .onHover { inside in if inside { listen(model) } }
                .onTapGesture { if listening(.now) { listenUntil = nil } else { listen(model) } }
                .onChange(of: model.text) {
                    if let until = listenUntil, Date() < until { TimerSound.shared.play(sound, volume: volume / 100) }
                }
        }
        // The window lost focus: stop now instead of after `seconds`.
        .onChange(of: activeState) { if activeState == .inactive { listenUntil = nil } }
    }

    private func listening(_ now: Date) -> Bool {
        sound != .off && (listenUntil.map { $0 > now } ?? false)
    }

    private func listen(_ model: TimerModel) {
        guard sound != .off, model.ticking else { return }
        listenUntil = Date().addingTimeInterval(TimeInterval(seconds))
    }
}

/// Renders a `TimerModel` only: flip cards, the wheel or plain digits, the bar and the caption. Colour runs from green
/// to red with the fraction of time left; without a countdown it is the tone.
struct TimerView: View {
    let model: TimerModel
    let style: TimerStyle
    let listening: Bool
    /// A timer with sources keeps one height in every source (running → idle → offline never moves the page): a
    /// hidden copy with the bar and the caption line sits under it.
    var reserve = false
    @Environment(\.umbra) private var theme

    var body: some View {
        if reserve {
            ZStack(alignment: .top) {
                content(Self.full(model)).hidden().accessibilityHidden(true)
                content(model)
            }
        } else {
            content(model)
        }
    }

    /// The same model with every line present: the bar and a caption.
    private static func full(_ model: TimerModel) -> TimerModel {
        var full = model
        full.fraction = model.fraction ?? 0
        full.caption = model.caption ?? " "
        return full
    }

    @ViewBuilder
    private func content(_ model: TimerModel) -> some View {
        let ink = model.fraction.map(color)
        let digits = ink ?? model.tone?.umbra.color(theme.palette) ?? theme.palette.fg
        VStack(spacing: 0) {
            Group {
                switch style {
                case .flip: valueBody(model, color: ink) { FlipClock(text: model.text, ink: digits) }
                case .roll: valueBody(model, color: ink) { WheelText(text: model.text, ink: digits) }
                case .off: BigValue(model.text, caption: model.caption, tone: model.tone?.umbra, color: ink, progress: model.fraction)
                }
            }
            // The quiet line: this Mac's clock is off the server's (`ServerClock.note`).
            if let note = model.note {
                Text(note).font(.system(size: 11)).foregroundStyle(theme.palette.fg3).multilineTextAlignment(.center)
                    .frame(maxWidth: 320).padding(.top, -10).padding(.bottom, 14)
            }
        }
        .overlay {
            if listening {
                RoundedRectangle(cornerRadius: 12).strokeBorder((ink ?? theme.palette.fg).opacity(0.35), lineWidth: 1)
            }
        }
    }

    /// Same order and padding as `BigValue`, with an animated value (flip cards or the wheel).
    private func valueBody(_ model: TimerModel, color: Color?, @ViewBuilder value: () -> some View) -> some View {
        VStack(spacing: 10) {
            value()
            if let progress = model.fraction { Progress(progress, color: color).frame(maxWidth: 320) }
            if let caption = model.caption { Text(caption).font(.system(size: 13)).foregroundStyle(theme.palette.fg3) }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 22)
        .padding(.bottom, 18)
        .padding(.horizontal, 14)
    }

    private func color(_ fraction: Double) -> Color {
        let ok = NSColor(theme.palette.ok), danger = NSColor(theme.palette.danger)
        return Color(nsColor: danger.blended(withFraction: fraction, of: ok) ?? ok)
    }
}

/* ---------- chart ---------- */

private let ukLocale = Locale(identifier: "uk_UA")
private func dateFormatter(_ template: String) -> DateFormatter {
    let f = DateFormatter()
    f.locale = ukLocale
    f.setLocalizedDateFormatFromTemplate(template)
    return f
}
private let timeFormat = dateFormatter("HH:mm")
private let monthFormat = dateFormatter("LLL")
private let dayFormat = dateFormatter("d MMM")

func formatValue(_ value: Double, _ format: UiChart.Format?) -> String {
    switch format {
    case .duration:
        let h = Int(value / 3600), m = Int((value.truncatingRemainder(dividingBy: 3600) / 60).rounded())
        return h > 0 ? "\(h) год \(m) хв" : "\(m) хв"
    case .bytes: return value > 1e6 ? String(format: "%.1f МБ", value / 1e6) : "\(Int((value / 1e3).rounded())) КБ"
    case .percent: return "\(Int(value.rounded()))%"
    case .number: return String(format: "%.1f", value)
    case .count, nil: return "\(Int(value.rounded()))"
    }
}

func formatBucket(_ date: Date, _ unit: UiChart.Unit) -> String {
    switch unit {
    case .minute, .hour: timeFormat.string(from: date)
    case .month: monthFormat.string(from: date)
    case .day, .week: dayFormat.string(from: date)
    }
}

/// `ChartNode` → `Chart` (`.u-chart`): head with the hovered bucket, bars, axis, legend.
/// Equatable: a page pushed again with the same points skips the chart's body (`.equatable()` at the call site).
/// With `periods`: a segmented switch in the head; the chosen period (this client's state, `period` or the first at
/// start) gives the points, unit, average, metrics, insights and the empty text — every period already came.
struct ChartNode: View, Equatable {
    let node: UiChart
    @State private var periodId: String?

    static func == (a: ChartNode, b: ChartNode) -> Bool { a.node == b.node }

    var body: some View {
        let periods = node.periods ?? []
        let period = periods.first { $0.id == (periodId ?? node.period) } ?? periods.first
        let unit = period?.unit ?? node.unit
        Chart(node.title,
              points: (period?.points ?? node.points).map {
                  ChartPoint(start: $0.start, value: $0.value, series: $0.series ?? "", mark: $0.mark ?? false)
              },
              tone: node.tone?.umbra ?? .accent,
              tones: (node.tones ?? [:]).mapValues(\.umbra),
              limit: node.limit,
              average: (period?.average ?? (period == nil ? node.average : nil)).map { ($0.value, $0.label) },
              metrics: (period?.metrics ?? (period == nil ? node.metrics : nil) ?? []).map { ChartMetric($0.label, $0.value) },
              insights: (period?.insights ?? (period == nil ? node.insights : nil) ?? []).map {
                  ChartInsight(id: $0.id, title: $0.title, text: $0.text, tone: $0.tone?.umbra ?? .red)
              },
              empty: period?.empty,
              periods: periods.map { Option($0.id, $0.label) },
              period: periods.count > 1 ? Binding(get: { period?.id ?? "" }, set: { periodId = $0 }) : nil,
              bucketLabel: { formatBucket($0, unit) },
              valueLabel: { formatValue($0, node.format) })
    }
}

/* ---------- item ---------- */

/// `.u-item`: head (icon, title, badge, control, one action or the menu), tags, `CopyValue`, comment.
/// `open`: a chevron at the end and a click on the card opens that page, when this client has it.
struct ItemNode: View {
    let node: UiItem
    let send: SendEvent
    @Environment(\.sduiOpen) private var opener
    @EnvironmentObject private var runner: RunAction

    var body: some View {
        let page = node.open.flatMap { opener.can($0) ? $0 : nil }
        let row = Item(node.title, symbol: node.icon?.symbol, tone: node.icon?.tone.umbra, copy: node.copy?.value,
                  copyCaption: node.copy?.label, comment: node.comment) {
            ForEach(Array((node.tags ?? []).enumerated()), id: \.offset) { Chip($0.element.label, tone: $0.element.tone?.umbra) }
        } trailing: {
            if let s = node.status { Badge(s.label, tone: s.tone.umbra) }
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

/// A row's link icon: `href` opens in the browser (the server gets nothing).
struct ItemToolButton: View {
    let tool: UiItemTool

    var body: some View {
        if let link = tool.link {
            IconButton("arrow.up.right.square", label: tool.label) { NSWorkspace.shared.open(link) }
        }
    }
}

/// `picker`: groups and options are this client's view state; the gear of an option runs its own action. `.id` resets
/// the view when the server changes the set of groups or options.
struct PickerNode: View {
    let node: UiPicker
    let send: SendEvent
    @EnvironmentObject private var runner: RunAction

    var body: some View {
        let key = node.groups.map { "\($0.value):\($0.options.map(\.value).joined(separator: ","))" }.joined(separator: "|")
        Picker(label: node.label, selected: node.selected, groups: node.groups, hint: node.hint, actions: node.actions ?? [:]) {
            runner.run(fromMenuItem($0), send: send)
        }
        .id(key)
    }
}

/* ---------- notice / qr ---------- */

/// `.u-notice`: icon in the variant's tone, title over the text, a close button when the server allows it.
/// Whether it shows is the state's call (`show`, `once`; `renderNodes`). × only with `dismiss`: a click hides the
/// notice at once (pending) and sends the action; then the state decides (a closed one-time notice lands in
/// `notices.dismissed`). `send` reports no result here, so a failed action shows as the server's error toast and the
/// notice comes back when the page is opened again.
struct NoticeNode: View {
    let node: UiNotice
    let send: SendEvent
    @State private var pending = false

    var body: some View {
        if !pending {
            Notice(tone: node.variant.tone, symbol: node.icon?.symbol ?? symbol,
                        title: node.title ?? node.text, text: node.title == nil ? nil : node.text) {
                if let dismiss = node.dismiss {
                    IconButton("xmark", label: "Закрити") {
                        pending = true
                        send(.action(dismiss))
                    }
                }
            }
        }
    }

    private var symbol: String {
        switch node.variant {
        case .info: "info.circle"
        case .warn: "exclamationmark.triangle"
        case .error: "xmark.circle"
        }
    }
}

/// `QrNode`: the code at 160 pt in a card; a click opens it enlarged in a dialog. With `imageUrl` the picture comes
/// from the QR service; without it, or while / when the image does not load, the MaControl-style code is drawn here.
struct QrNode: View {
    let value: String
    var imageUrl: URL? = nil
    var body: some View {
        if let imageUrl { QrImageCard(value: value, imageUrl: imageUrl) } else { QrCard(value) }
    }
}

/// True while a tab's content is on its first frame: heavy nodes (charts) draw a skeleton of their size instead.
private struct SduiSkeletonKey: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    var sduiSkeleton: Bool {
        get { self[SduiSkeletonKey.self] }
        set { self[SduiSkeletonKey.self] = newValue }
    }
}
