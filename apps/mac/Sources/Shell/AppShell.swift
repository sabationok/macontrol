import AppKit
import SwiftUI

/// Port of `web/src/shell/app-shell.tsx`. Same parts in the same order:
/// - sidebar `.s-side`: host block, module menu with chevrons, the «Система» group, the source plaque at the bottom;
/// - top band `.s-top`: the top menu item, or the crumbs and current level in one header line as on the web;
/// - the level's NavTabs `.s-tabs`;
/// - `SourceBanner`;
/// - content `.s-content`: max-width 760, 18 pt between blocks, `PageNodes` followed by page notices.
/// The menu comes from `Navigation/SidebarSections.swift`; crumbs, tabs and the selected tab from `navOf` (`Nav/NavOf.swift`).
struct AppShell: View {
    @ObservedObject var server: ServerConnection
    let options: LaunchOptions
    @State private var hash: String?
    @StateObject private var runner = RunAction()
    @AppStorage(ThemeChoice.key) private var storedTheme = ThemeChoice.defaultTheme.rawValue
    private let devBuild: DevBuild?

    init(server: ServerConnection, options: LaunchOptions) {
        self.server = server
        self.options = options
        _hash = State(initialValue: options.page)
        devBuild = AppInfo.devBuild(options)
    }

    var body: some View {
        let sections = sidebarSections(server.shell)
        let all = sidebarPages(sections)
        let index = server.shell?.pages ?? []
        // The hash is a route: the page id and, for a template page (`UiPageInfo.params`), its params
        // (`memory-app/<key>`). A detail page is not in the menu: it is looked up in the index apart.
        let route = Route.parse(hash ?? "") { id in index.first { $0.id == id }?.params }
        let page = all.first { $0.id == route.pageId } ?? index.first { $0.id == route.pageId && $0.detail == true } ?? all.first
        let params = page?.id == route.pageId ? route.params : [:]
        let routeOf = { (p: UiPageInfo) in Route.page(p.id, p.params, params) }
        let current = page.map(routeOf)
        let detail = page?.detail == true
        let nav = navOf(index, server.shell?.modules ?? [], page?.id)
        // `T` (the tab owner) is never a tab. On a top item's own page (one crumb, no tab selected) the header shows its name as the
        // title; a nested owner (Telegram › Бот) already shows crumbs; one level deeper (a tab or a detail page) the title turns into crumbs and the header gets lower.
        let asTitle = !detail && nav.selectedTab == nil && nav.crumbs.count == 1
        let labelOf = moduleLabels(server.shell, sections)
        // Titles of template pages come from the state (`bind` with `{key}`): one index entry serves every record.
        let titleOf = { (p: UiPageInfo) -> String in
            guard case .object(let bind)? = p.bind.map({ Route.fillDeep($0, params) }), case .object(let props)? = bind["props"],
                  case .string(let path)? = props["title"], case .string(let title)? = AppStateJSON.read(server.appState, path) else { return p.title }
            return title
        }
        // Each crumb gets one link; a template parent without its params in the route is skipped. The last crumb is the
        // current name (the detail page itself, or `T`), the rest are links up the tree.
        let name = { (p: UiPageInfo) in p.detail == true ? titleOf(p) : labelOf(p) }
        let linked: [Crumb] = nav.crumbs.filter { $0.id == page?.id || ($0.params ?? []).allSatisfy { params[$0] != nil } }
            .map { Crumb(id: routeOf($0), title: name($0)) }
        let ancestors = Array(linked.dropLast())
        let currentName = linked.last?.title ?? "MaControl"
        let tabs = nav.tabs

        Shell(chrome: .unifiedToolbar) {
            Sidebar(groups: navGroups(sections, labelOf, open: nav.crumbs.first?.id), selection: $hash) {
                host
            } footer: {
                // The plaque sits at the very bottom, no reserved gap (owner, 2026-11-30); the dev indicator's
                // floating button can be dragged to any corner.
                source
            }
        } header: { ctx in
            NavHeader(currentName, crumbs: ancestors,
                      onBack: ancestors.last.map { up in { hash = up.id } },
                      onMenu: ctx.compact ? ctx.toggleSidebar : nil,
                      onCrumb: { hash = $0.id },
                      onCurrent: nav.selectedTab != nil ? linked.last.map { owner in { hash = owner.id } } : nil,
                      asTitle: asTitle)
        } bar: { _ in
            if !tabs.isEmpty, let id = page?.id {
                ChoiceNavTabs(selection: Binding(get: { id }, set: { hash = $0 }),
                              options: tabs.map { Option($0.id, $0.tab ?? $0.title) })
            }
        } content: { _ in
            VStack(alignment: .leading, spacing: 18) {
                SourceBanner(server: server)
                if let id = page?.id, server.stale.contains(id) {
                    // «Автооновлення UI» is off: the server only said this page changed.
                    Notice(tone: .accent, symbol: "arrow.clockwise", title: "Сторінка оновилась",
                           text: "Сервер змінив цю сторінку") {
                        Button("Оновити") { server.reload(id) }.buttonStyle(.umbra(.accent, size: .small))
                    }
                }
                // «Вигляд» of «Налаштування»: the server gives the tab and its label, this client draws what it owns.
                if page?.id == Self.appearancePageId {
                    AppearanceSection(theme: Binding(get: { theme }, set: { storedTheme = $0.rawValue }))
                    TimerSection()
                }
                if let page, let current, let content = server.pages[current] {
                    PageNodes(nodes: content.nodes, send: server.send, pageId: page.id)
                        .environmentObject(server.conditionState)
                        .environment(\.conditionModule, page.module)
                    ForEach(PageBanner.forPage(page.id, in: server.appState)) { banner in
                        Notice(tone: banner.tone, symbol: banner.symbol, title: banner.text)
                    }
                } else if server.connected, page.map({ !server.missing.contains($0.id) }) ?? true {
                    PageWaiting(label: page == nil ? "Чекаю дані від сервера…" : "Чекаю сторінку від сервера…")
                }
            }
            .frame(minWidth: 0, maxWidth: .infinity, alignment: .topLeading)
            .id(current)
            // The app asks only the page on screen; later changes come as `layout.updated` and are pulled.
            .task(id: current) { if let page, let current { server.open(page.id, route: current, params: params) } }
        }
        // Server toasts (`notify`): the queue is ServerConnection's, Umbra only draws it.
        .overlay { ToastStack(server.toasts).allowsHitTesting(false) }
        // `open` on a list row or an item card: only to a page of this client's index.
        // A route of a template page (`memory-app/<key>`) counts by its page id; detail pages are in the index only.
        .environment(\.sduiOpen, SduiOpen(can: { target in
            let id = Route.parse(target) { id in index.first { $0.id == id }?.params }.pageId
            return all.contains { $0.id == id } || index.contains { $0.id == id && $0.detail == true }
        }, open: { hash = $0 }))
        .environment(\.sduiDebugSources, server.debugSources)
        .environmentObject(runner)
        .runActionDialog(runner)
        .onReceive(server.$proof) { runner.proofArrived($0) }
        .umbraTheme(ThemeMode(rawValue: theme.rawValue) ?? .dark,
                    translucent: !options.render || options.translucent)
        .onChange(of: theme) { NSApp.appearance = $0.appearance }
        .umbraVibrancyPreview(options.wallpaper.flatMap { NSImage(contentsOfFile: $0) })
        .devIndicator(build: devBuild, preview: AppInfo.devPreview(options))
    }

    /// Port of `client-pages.tsx`: the server's page whose content is this client's own (theme, timer).
    private static let appearancePageId = "settings-appearance"

    /// The stored client theme; `--theme` (screenshots) wins over it.
    private var theme: ThemeChoice {
        options.theme.flatMap(ThemeChoice.init(rawValue:)) ?? ThemeChoice.stored(storedTheme)
    }
}
