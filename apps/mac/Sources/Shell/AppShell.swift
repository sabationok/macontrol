import AppKit
import SwiftUI

/// Port of `web/src/shell/app-shell.tsx`. Same parts in the same order:
/// - sidebar `.s-side`: host block, module menu with chevrons, the «Система» group, the source plaque at the bottom;
/// - top band `.s-top`: the top menu item, or the crumbs and current level in one header line as on the web;
/// - the level's NavTabs `.s-tabs`;
/// - `SourceBanner`;
/// - content `.s-content`: max-width 760, 18 pt between blocks, `PageNodes` followed by page notices.
/// The menu comes from `Lib/SidebarSections.swift` (`sidebarSections` / `pathTo` / `levelOf`).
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
        let path = pathToPage(sections, page, index)
        let level = detail ? (level: nil, tabs: []) : levelOf(path)
        let tabs = level.tabs
        // As on the web, the first two levels show the top menu item's title.
        // Deeper levels show the path from the module to the tab level in the header line.
        let top = path.first
        let levelAt = level.level.flatMap { l in path.firstIndex { $0.page.id == l.page.id } } ?? -1
        let crumbs = levelAt > 0 ? Array(path[...levelAt]) : []
        let crumbLevel = crumbs.last?.page
        let labelOf = moduleLabels(server.shell, sections)
        // Titles of template pages come from the state (`bind` with `{key}`): one index entry serves every record.
        let titleOf = { (p: UiPageInfo) -> String in
            guard case .object(let bind)? = p.bind.map({ Route.fillDeep($0, params) }), case .object(let props)? = bind["props"],
                  case .string(let path)? = props["title"], case .string(let title)? = AppStateJSON.read(server.appState, path) else { return p.title }
            return title
        }
        // Each ancestor gets one link. Template parents use their own params from the current route.
        let detailCrumbs: [Crumb] = detail ? path.dropLast().compactMap { node in
            guard (node.page.params ?? []).allSatisfy({ params[$0] != nil }) else { return nil }
            let label = node.page.detail == true ? titleOf(node.page) : labelOf(node.page)
            return Crumb(id: routeOf(node.page), title: label)
        } : []
        let ancestors = detail ? detailCrumbs : crumbs.dropLast().map {
            Crumb(id: routeOf($0.page), title: labelOf($0.page))
        }

        Shell(chrome: .unifiedToolbar) {
            Sidebar(groups: navGroups(sections, labelOf), selection: $hash) {
                host
            } footer: {
                // The plaque sits at the very bottom, no reserved gap (owner, 2026-11-30); the dev indicator's
                // floating button can be dragged to any corner.
                source
            }
        } header: { ctx in
            if detail, let page {
                Header(titleOf(page), crumbs: ancestors,
                       onBack: ancestors.last.map { up in { hash = up.id } },
                       onMenu: ctx.compact ? ctx.toggleSidebar : nil,
                       onCrumb: { hash = $0.id })
            } else if let crumbLevel {
                Header(labelOf(crumbLevel), crumbs: ancestors,
                       onBack: ancestors.last.map { up in { hash = up.id } },
                       onMenu: ctx.compact ? ctx.toggleSidebar : nil,
                       onCrumb: { hash = $0.id })
            } else {
                Header(top.map { labelOf($0.page) } ?? "MaControl",
                       onMenu: ctx.compact ? ctx.toggleSidebar : nil)
            }
        } bar: { _ in
            if !tabs.isEmpty, let id = page?.id {
                NavTabs(selection: Binding(get: { id }, set: { hash = $0 }),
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
                    ForEach(PageBanner.forPage(page.id, in: server.appState)) { banner in
                        Notice(tone: banner.tone, symbol: banner.symbol, title: banner.text)
                    }
                } else if server.connected, page.map({ !server.missing.contains($0.id) }) ?? true {
                    PageWaiting(label: page == nil ? "Чекаю дані від сервера…" : "Чекаю сторінку від сервера…")
                }
            }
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

    /// `.s-host`: app title, then «host · онлайн/офлайн»; the icon is accent while the Mac is online.
    private var host: some View {
        let online = server.connected && server.macOnline
        return SidebarHost(server.shell?.app.title ?? "MaControl",
                                subtitle: "\(server.macHost) · \(online ? "онлайн" : "офлайн")",
                                online: online)
    }

    /// `.s-demo`: where the layout comes from and whether clicks reach the server. The build's name and version are in
    /// the dev indicator, not here.
    @ViewBuilder
    private var source: some View {
        switch server.origin {
        case .socket where server.connected:
            SidebarSource("Сервер активний", detail: "Зміни видно одразу", symbol: "bolt.horizontal",
                               tone: .green)
        case .socket:
            SidebarSource("Сервер недоступний", detail: server.launchNote ?? "Пробую підключитися знову", symbol: "bolt.horizontal",
                               tone: .red)
        case .file:
            SidebarSource("Знімок з файлу", detail: "Кнопки нічого не роблять")
        }
    }

    /// `NavNode` / `SubNode`: a disabled module stays visible, greyed, with the reason as a hint; it does not expand.
    private func navGroups(_ sections: [SidebarSection], _ labelOf: (UiPageInfo) -> String) -> [SidebarGroup] {
        let disabledOf = Dictionary((server.shell?.modules ?? []).compactMap { m in m.disabled.map { (m.id, $0) } },
                                    uniquingKeysWith: { a, _ in a })
        func item(_ node: SidebarNode, top: Bool) -> SidebarItem {
            let disabled = top ? disabledOf[node.page.module] : nil
            return SidebarItem(id: node.page.id, title: labelOf(node.page),
                                    symbol: top ? node.page.icon.symbol : nil,
                                    disabled: disabled != nil, hint: disabled,
                                    children: disabled == nil ? node.children.map { item($0, top: false) } : [])
        }
        return sections.map { section in
            SidebarGroup(id: section.key, title: section.key == "system" ? "Система" : nil,
                              items: section.nodes.map { item($0, top: true) })
        }
    }
}

/// `SourceBanner`: only a page that did not parse. Whether the server answers is the sidebar's server line, not a
/// banner on every page.
struct SourceBanner: View {
    @ObservedObject var server: ServerConnection

    var body: some View {
        if server.connected, let problem = server.problem {
            Notice(tone: .yellow, symbol: "exclamationmark.triangle", title: "Сторінка не розібралась", text: problem)
        }
    }
}

/// Port of `moduleLabels` in `web/src/shell/app-shell.tsx`: the name of a menu item, crumb and title. A page
/// that starts a module (top level, or a nested module like Групи under Telegram) is named by the module's title from
/// `shell.modules`, not by its own `title`, so the menu item does not change when the server renames the page
/// (Awake → «Сесія», «Огляд»). System pages and a module's subpages keep their own `title`. Tabs are not touched.
func moduleLabels(_ shell: UiShell?, _ sections: [SidebarSection]) -> (UiPageInfo) -> String {
    var parentModule: [String: String?] = [:]
    func walk(_ nodes: [SidebarNode], _ parent: UiPageInfo?) {
        for node in nodes {
            parentModule[node.page.id] = .some(parent?.module)
            walk(node.children, node.page)
        }
    }
    sections.forEach { walk($0.nodes, nil) }
    let titles = Dictionary((shell?.modules ?? []).map { ($0.id, $0.title) }, uniquingKeysWith: { a, _ in a })
    return { page in
        let startsModule = (page.group == .modules || page.group == .debug) && (parentModule[page.id] ?? nil) != page.module
        return (startsModule ? titles[page.module] : nil) ?? page.title
    }
}
