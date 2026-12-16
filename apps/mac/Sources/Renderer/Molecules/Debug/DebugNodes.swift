import SwiftUI

/// This client's own copy of what the server sent, for `json` nodes with `source`: the state, the route index, the
/// loaded pages. Set by the shell from `ServerConnection`; empty in a window without it.
struct SduiDebugSources {
    var state: () -> JSONValue? = { nil }
    var index: () -> JSONValue? = { nil }
    var pages: () -> JSONValue? = { nil }
    /// Debug «Усе з сервера»: ask every page of the index again (kept apart from the opened ones), and read what came.
    var fetchAll: () -> Void = {}
    var fetched: () -> Fetched = { Fetched() }

    struct Fetched {
        var pages: [String: JSONValue] = [:]
        var done = 0
        var total = 0
    }
}

private struct SduiDebugSourcesKey: EnvironmentKey { static let defaultValue = SduiDebugSources() }

extension EnvironmentValues {
    var sduiDebugSources: SduiDebugSources {
        get { self[SduiDebugSourcesKey.self] }
        set { self[SduiDebugSourcesKey.self] = newValue }
    }
}

/// `json`: JsonViewer over `value`, or over a client source read again every 2 s while the page is open (the server
/// does not resend them, the client's copy changes under the page). `source: app` is the whole content (navigation
/// and pages with every node) in three views and two levels, both owned by the client.
struct JsonNode: View {
    let node: UiJson
    @Environment(\.sduiDebugSources) private var sources
    @State private var level: String?

    var body: some View {
        if node.source == .app {
            TimelineView(.periodic(from: .now, by: 2)) { _ in app }
        } else if let source = node.source {
            TimelineView(.periodic(from: .now, by: 2)) { _ in
                JsonViewer(value: read(source), empty: node.empty ?? "Порожньо")
            }
        } else {
            JsonViewer(value: node.value, empty: node.empty ?? "Порожньо")
        }
    }

    private var currentLevel: String { level ?? node.levels?.start ?? "loaded" }

    @ViewBuilder
    private var app: some View {
        let full = currentLevel == "full"
        let fetched = sources.fetched()
        let held: [String: JSONValue] = if case .object(let pages)? = sources.pages() { pages } else { [:] }
        let pages = full ? held.merging(fetched.pages) { _, new in new } : held
        let shell = sources.index()
        let progress = full && fetched.done < fetched.total ? node.levels.map {
            $0.progress.replacingOccurrences(of: "{done}", with: String(fetched.done)).replacingOccurrences(of: "{total}", with: String(fetched.total))
        } : nil
        JsonViewer(value: AppContent.tree(shell: shell, pages: pages), empty: node.empty ?? "Порожньо",
                   indexValue: AppContent.index(shell: shell, pages: pages),
                   views: node.views?.items.map { Option($0.id, $0.label) },
                   startView: node.views?.start,
                   levels: node.levels?.items.map { Option($0.id, $0.label) },
                   level: Binding(get: { currentLevel }, set: { level = $0; if $0 == "full" { sources.fetchAll() } }),
                   note: progress)
            .onAppear { if currentLevel == "full" { sources.fetchAll() } }
    }

    private func read(_ source: UiJson.Source) -> JSONValue? {
        switch source {
        case .state: JsonNode.withoutDebugBranch(sources.state())
        case .index: sources.index()
        case .pages: sources.pages()
        case .app: nil
        }
    }

    /// The state without `debug`: its records change every second and would only get in the way.
    static func withoutDebugBranch(_ state: JSONValue?) -> JSONValue? {
        guard case .object(var root)? = state else { return state }
        root.removeValue(forKey: "debug")
        return .object(root)
    }
}

/// `masterDetail`: filters, pause and clear are this client's view state; labels come from the server.
struct MasterDetailNode: View {
    let node: UiMasterDetail
    @State private var filters: [String: String] = [:]
    @State private var paused: [UiMasterDetail.Item]?
    @State private var cleared: Set<String> = []
    @State private var selected: String?

    var body: some View {
        let shown = (paused ?? node.items).filter { item in
            !cleared.contains(item.id) && filters.allSatisfy { key, value in value.isEmpty || item.data?[key] == value }
        }
        let current = shown.first { $0.id == selected }
        ListLayout {
            ForEach(node.filters, id: \.key) { filter in
                ListFilter(label: filter.label,
                           selection: Binding(get: { filters[filter.key] ?? "" }, set: { filters[filter.key] = $0 }),
                           options: filter.options.map { Option($0.value, $0.label) })
            }
        } actions: {
            Button(paused == nil ? node.labels.pause : node.labels.resume) { paused = paused == nil ? node.items : nil }
                .buttonStyle(.umbra(.default, size: .small))
            Button(node.labels.clear) { cleared.formUnion(node.items.map(\.id)) }
                .buttonStyle(.umbra(.ghost, size: .small))
        } content: {
            MasterDetail(rows: shown.map { .init(id: $0.id, label: $0.label, hint: $0.hint, value: $0.value, chip: $0.chip,
                                                 danger: $0.tone == .red) },
                         selection: $selected, empty: node.empty ?? "", detailEmpty: node.detailEmpty ?? "") {
                JsonViewer(value: current?.detail, openDepth: 2)
            }
        }
    }
}

/// A node type this build does not know: nothing on screen, a report to the server's Debug journal while it records.
struct UnknownNode: View {
    let id: String

    var body: some View {
        Color.clear.frame(width: 0, height: 0)
            .onAppear { DebugReporter.shared.report(kind: "node.unknown", name: id) }
    }
}
