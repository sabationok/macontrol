import AppKit
import SwiftUI

/// Port of `web/src/shell/app-shell.tsx`. Same parts in the same order:
/// - sidebar `.s-side`: host block, module menu with chevrons, the «Система» group, the source plaque at the bottom;
/// - top band `.s-top`: h1 (the top menu item);
/// - `.s-crumbs` below the second level only;
/// - the level's NavTabs `.s-tabs`;
/// - `SourceBanner`;
/// - content `.s-content`: max-width 760, 18 pt between blocks, `PageNodes`.
/// The menu comes from `Lib/SidebarSections.swift` (`sidebarSections` / `pathTo` / `levelOf`).
struct AppShell: View {
    @ObservedObject var server: ServerConnection
    let options: LaunchOptions
    @State private var hash: String?
    @State private var settingsTab = SettingsTab.general
    @StateObject private var runner = RunAction()
    @AppStorage(ThemeChoice.key) private var storedTheme = ThemeChoice.defaultTheme.rawValue
    private let devBuild: DevBuild?

    init(server: ServerConnection, options: LaunchOptions) {
        self.server = server
        self.options = options
        // `--page settings/appearance` opens a client settings tab (screenshots), the same hash as the web.
        let parts = options.page?.split(separator: "/", maxSplits: 1).map(String.init)
        _hash = State(initialValue: parts?.first)
        _settingsTab = State(initialValue: parts.flatMap { $0.count > 1 ? SettingsTab(rawValue: $0[1]) : nil } ?? .general)
        devBuild = AppInfo.devBuild(options)
    }

    var body: some View {
        let sections = sidebarSections(server.shell)
        let all = sidebarPages(sections)
        let page = all.first { $0.id == hash } ?? all.first
        let path = pathTo(sections, page?.id)
        let level = levelOf(path)
        let tabs = level.tabs
        // The header always names the top menu item (module or system page); the tabs under it are the navigation
        // inside. Crumbs only below the second level: their own row between header and tabs, module → tab level.
        let top = path.first
        let levelAt = level.level.flatMap { l in path.firstIndex { $0.page.id == l.page.id } } ?? -1
        let crumbs = levelAt > 0 ? Array(path[...levelAt]) : []
        let labelOf = moduleLabels(server.shell, sections)
        // «Налаштування» without server tabs gets the client's own: «Загальні» (server sections) · «Вигляд» (theme, timer).
        let isSettings = page?.id == SettingsTab.pageId && tabs.isEmpty

        Shell(chrome: .unifiedToolbar) {
            Sidebar(groups: navGroups(sections, labelOf), selection: $hash) {
                host
            } footer: {
                // The plaque sits at the very bottom, no reserved gap (owner, 2026-11-30); the dev indicator's
                // floating button can be dragged to any corner.
                source
            }
        } header: { ctx in
            Header(top.map { labelOf($0.page) } ?? "MaControl",
                        onMenu: ctx.compact ? ctx.toggleSidebar : nil)
        } bar: { _ in
            VStack(alignment: .leading, spacing: 0) {
                if !crumbs.isEmpty {
                    Breadcrumbs(crumbs.map { Crumb(id: $0.page.id, title: labelOf($0.page)) }) { hash = $0.id }
                }
                if !tabs.isEmpty, let id = page?.id {
                    NavTabs(selection: Binding(get: { id }, set: { hash = $0 }),
                                 options: tabs.map { Option($0.id, $0.title) })
                } else if isSettings {
                    NavTabs(selection: $settingsTab, options: SettingsTab.allCases.map { Option($0, $0.title) })
                }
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
                if isSettings, settingsTab == .appearance {
                    AppearanceSection(theme: Binding(get: { theme }, set: { storedTheme = $0.rawValue }))
                    TimerSection()
                } else if let page, let content = server.pages[page.id] {
                    PageNodes(nodes: content.nodes, send: server.send)
                    // Where the page is seen, when not everywhere: a quiet line at the very bottom, not in the header.
                    if let note = scopeNote(page.scope) { Note(note) }
                } else if server.connected, page.map({ !server.missing.contains($0.id) }) ?? true {
                    PageWaiting(label: page == nil ? "Чекаю дані від сервера…" : "Чекаю сторінку від сервера…")
                }
            }
            .id(isSettings ? "\(SettingsTab.pageId)/\(settingsTab.rawValue)" : page?.id)
            // The app asks only the page on screen; later changes come as `layout.updated` and are pulled.
            .task(id: page?.id) { if let id = page?.id { server.open(id) } }
        }
        // Server toasts (`notify`): the queue is ServerConnection's, Umbra only draws it.
        .overlay { ToastStack(server.toasts).allowsHitTesting(false) }
        .environmentObject(runner)
        .runActionDialog(runner)
        .umbraTheme(ThemeMode(rawValue: theme.rawValue) ?? .dark,
                    translucent: !options.render || options.translucent)
        .onChange(of: theme) { NSApp.appearance = $0.appearance }
        .umbraVibrancyPreview(options.wallpaper.flatMap { NSImage(contentsOfFile: $0) })
        .devIndicator(build: devBuild, preview: AppInfo.devPreview(options))
    }

    /// Port of `SCOPE_NOTE` in `web/src/shell/app-shell.tsx`.
    private func scopeNote(_ scope: UiPageInfo.Scope?) -> String? {
        switch scope {
        case .local: "Лише на Mac"
        case .mac: "Лише в аппці MaControl"
        default: nil
        }
    }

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
        let startsModule = page.group == .modules && (parentModule[page.id] ?? nil) != page.module
        return (startsModule ? titles[page.module] : nil) ?? page.title
    }
}
