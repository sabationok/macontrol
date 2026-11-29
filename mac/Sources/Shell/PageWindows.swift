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
            contentRect: NSRect(x: 0, y: 0, width: 900, height: 620),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered, defer: false)
        window.title = ref.title
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 560, height: 420)
        window.isReleasedWhenClosed = false
        let state = PageWindowState()
        window.contentView = NSHostingView(rootView: PageWindowView(server: server, windowId: ref.id, state: state))
        window.center()
        windows[ref.id] = window
        closing[ref.id] = NotificationCenter.default.addObserver(
            forName: NSWindow.willCloseNotification, object: window, queue: .main
        ) { _ in
            MainActor.assumeIsolated {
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

/// Вміст вікна: Umbra `Tree` з пунктів індексу ліворуч, вибрана сторінка праворуч — ті самі `PageNodes`, тема й
/// діалоги дій, що в головному вікні.
struct PageWindowView: View {
    @ObservedObject var server: ServerConnection
    let windowId: String
    @ObservedObject var state: PageWindowState
    @StateObject private var runner = RunAction()
    @AppStorage(ThemeChoice.key) private var storedTheme = ThemeChoice.defaultTheme.rawValue

    private var pages: [UiPageInfo] { server.shell?.pages.filter { $0.window == windowId } ?? [] }

    var body: some View {
        Tree(items: pages.map { page in
            TreeItem(id: page.id, label: page.title, parent: page.parent,
                     status: page.status.map { TreeStatus($0.label, tone: $0.tone.umbra) }, muted: page.muted ?? false)
        }, selection: $state.selection, treeWidth: 260) { id in
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if let id, let content = server.pages[id] {
                        PageNodes(nodes: content.nodes, send: server.send)
                    } else if let id, server.missing.contains(id) {
                        EmptyState("Сторінки вже немає", symbol: "questionmark")
                    } else {
                        EmptyState("Чекаю сторінку від сервера…", symbol: "hourglass")
                    }
                }
            }
        }
        .padding(.horizontal, 18)
        .padding(.top, 40)
        .padding(.bottom, 18)
        // Вибраний пункт тримається свіжим (`watch`), попередній відпускається; першим — перший пункт індексу.
        .onAppear { if state.selection == nil { state.selection = pages.first?.id } }
        .onChange(of: pages.first?.id) { _, first in if state.selection == nil { state.selection = first } }
        .onChange(of: state.selection) { previous, next in
            previous.map(server.unwatch)
            next.map(server.watch)
        }
        .overlay { ToastStack(server.toasts).allowsHitTesting(false) }
        .environmentObject(runner)
        .runActionDialog(runner)
        .umbraTheme(ThemeMode(rawValue: ThemeChoice.stored(storedTheme).rawValue) ?? .dark, translucent: true)
    }
}
