import AppKit
import SwiftUI

/// Окремі вікна з кнопки вікна (`UiButton.window`): одне вікно на id, повторна кнопка лише виводить його наперед.
/// Навігацію вікна аппка будує з індексу (сторінки з цим `window`), сторінку вибраного пункту бере за `id`, як головне
/// вікно. Нічого про зміст вікна аппка не знає: нові пункти, назви й бейджі приходять із сервера наживо.
@MainActor
enum PageWindows {
    /// Ставить AppDelegate на старті: те саме з'єднання, що й у головного вікна.
    static var server: ServerConnection?
    private static var windows: [String: NSWindow] = [:]
    private static var closing: [String: NSObjectProtocol] = [:]

    static func open(_ ref: UiWindowRef) {
        guard let server else { return }
        if let window = windows[ref.id] {
            window.makeKeyAndOrderFront(nil)
            return
        }
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 960, height: 640),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered, defer: false)
        window.title = ref.title
        window.minSize = NSSize(width: 560, height: 420)
        window.isReleasedWhenClosed = false
        let state = PageWindowState()
        let host = NSHostingView(rootView: PageWindowView(server: server, windowId: ref.id, title: ref.title, state: state))
        // Розмір вікна задає користувач, а не вміст: інакше хостинг тягне вікно за висотою дерева (ривки, не
        // зменшується, порожня смуга зверху).
        host.sizingOptions = []
        window.contentView = host
        // Кожне вікно повертається з власним останнім розміром і місцем.
        let frameName = "MaControl.window.\(ref.id)"
        if !window.setFrameUsingName(frameName) { window.center() }
        window.setFrameAutosaveName(frameName)
        windows[ref.id] = window
        closing[ref.id] = NotificationCenter.default.addObserver(
            forName: NSWindow.willCloseNotification, object: window, queue: .main
        ) { note in
            MainActor.assumeIsolated {
                // Звільнити autosave-назву, інакше знову відкрите вікно з тим самим id її не візьме.
                (note.object as? NSWindow)?.setFrameAutosaveName("")
                state.selection.map(server.unwatch)
                windows[ref.id] = nil
                closing.removeValue(forKey: ref.id).map(NotificationCenter.default.removeObserver)
            }
        }
        window.makeKeyAndOrderFront(nil)
    }
}

/// Вибраний пункт вікна: живе, поки живе вікно (його бачить і обробник закриття).
@MainActor
final class PageWindowState: ObservableObject {
    @Published var selection: String?
}

/// Вміст вікна в тому ж вигляді, що головне вікно (як налаштування в Mia: дерево на всю висоту ліворуч, праворуч
/// хедер із крихтами і сторінка): Umbra `Shell` + `Sidebar` з пунктів індексу + `Header`; ті самі `PageNodes`, тема,
/// прозорість і діалоги дій. Стан пункту (`status`, `muted`) — чіпом у хедері: `Sidebar` малює бейдж лише на верхніх.
struct PageWindowView: View {
    @ObservedObject var server: ServerConnection
    let windowId: String
    let title: String
    @ObservedObject var state: PageWindowState
    @StateObject private var runner = RunAction()
    @AppStorage(ThemeChoice.key) private var storedTheme = ThemeChoice.defaultTheme.rawValue

    private var pages: [UiPageInfo] { server.shell?.pages.filter { $0.window == windowId } ?? [] }

    var body: some View {
        let pages = pages
        let byId = Dictionary(pages.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let page = state.selection.flatMap { byId[$0] } ?? pages.first
        let crumbs = ancestors(of: page, byId)
        Shell(chrome: .unifiedToolbar) {
            Sidebar(groups: [SidebarGroup(id: windowId, items: items(pages, byId))], selection: $state.selection)
        } header: { ctx in
            Header(page?.title ?? title,
                   crumbs: crumbs.map { Crumb(id: $0.id, title: $0.title) },
                   onMenu: ctx.compact ? ctx.toggleSidebar : nil,
                   onCrumb: { state.selection = $0.id },
                   chip: page.flatMap(chip))
        } content: { _ in
            VStack(alignment: .leading, spacing: 18) {
                SourceBanner(server: server)
                if let page, let content = server.pages[page.id] {
                    PageNodes(nodes: content.nodes, send: server.send, pageId: page.id)
                        .environmentObject(server.conditionState)
                        .environment(\.conditionModule, page.module)
                } else if let page, server.missing.contains(page.id) {
                    EmptyState("Сторінки вже немає", symbol: "questionmark")
                } else if server.connected {
                    EmptyState("Чекаю сторінку від сервера…", symbol: "hourglass")
                }
            }
            .id(page?.id)
        }
        // Вибраний пункт тримається свіжим (`watch`), попередній відпускається; першим — перший пункт індексу.
        .onAppear { if state.selection == nil { state.selection = pages.first?.id } }
        .onChange(of: pages.first?.id) { _, first in if state.selection == nil { state.selection = first } }
        .task(id: state.selection) { if let id = state.selection { server.watch(id) } }
        .onChange(of: state.selection) { previous, _ in previous.map(server.unwatch) }
        .overlay { ToastStack(server.toasts).allowsHitTesting(false) }
        .environment(\.sduiDebugSources, server.debugSources)
        .environmentObject(runner)
        .runActionDialog(runner)
        .onReceive(server.$proof) { runner.proofArrived($0) }
        .umbraTheme(ThemeMode(rawValue: ThemeChoice.stored(storedTheme).rawValue) ?? .dark, translucent: true)
    }

    /// Плоский індекс → дерево `Sidebar`: корені — пункти без батька (або з батьком поза вікном), в порядку індексу.
    private func items(_ pages: [UiPageInfo], _ byId: [String: UiPageInfo]) -> [SidebarItem] {
        func isRoot(_ page: UiPageInfo) -> Bool { page.parent.map { byId[$0] == nil } ?? true }
        func item(_ page: UiPageInfo, top: Bool, seen: Set<String>) -> SidebarItem {
            let seen = seen.union([page.id])
            let children = pages.filter { $0.parent == page.id && !seen.contains($0.id) }
            return SidebarItem(id: page.id, title: page.title, symbol: top ? page.icon.symbol : nil,
                               badge: top ? page.status?.label : nil,
                               children: children.map { item($0, top: false, seen: seen) })
        }
        return pages.filter(isRoot).map { item($0, top: true, seen: []) }
    }

    /// Батьки вибраного пункту від кореня: крихти хедера.
    private func ancestors(of page: UiPageInfo?, _ byId: [String: UiPageInfo]) -> [UiPageInfo] {
        var chain: [UiPageInfo] = []
        var next = page?.parent.flatMap { byId[$0] }
        while let current = next, !chain.contains(where: { $0.id == current.id }) {
            chain.insert(current, at: 0)
            next = current.parent.flatMap { byId[$0] }
        }
        return chain
    }

    private func chip(_ page: UiPageInfo) -> String? {
        if page.muted == true { return "ще не підключено" }
        return page.status?.label
    }
}
