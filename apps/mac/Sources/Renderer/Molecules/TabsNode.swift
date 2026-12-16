import SwiftUI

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
