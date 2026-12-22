import Foundation

/// The server pushes the route index, state and toasts. The app asks for layouts and node data over the socket.
/// Changes to state or node data rebuild the kept pages from their cached layout rows.
@MainActor
final class ServerConnection: ObservableObject {
    @Published var shell: UiShell?
    /// Pages the app has, by id; built into render nodes when they arrive.
    @Published var pages: [String: UiPageContent] = [:]
    /// Pages the server does not know (`layout.notFound`).
    @Published var missing: Set<String> = []
    @Published var connected = false
    /// A page or message that did not parse. Shown on top of the page.
    @Published var problem: String?
    /// Why the app cannot start the server (no agent in the build, no Node…). Shown in the sidebar's server line.
    @Published var launchNote: String?
    /// Where the layout comes from (web `UiSource`): the running server's socket, or a file for snapshots.
    @Published var origin: LayoutOrigin = .socket
    /// Toasts the server sent (`notify`), newest last, at most three.
    @Published var toasts: [Toast] = []
    /// Pages the server changed while «Автооновлення UI» is off: they show «Оновити» until asked again.
    @Published var stale: Set<String> = []
    /// The owner's Touch ID grant (`<module>.live.proof`) the server last issued; nil once used or expired.
    @Published private(set) var proof: OwnerProof?
    /// `mac.online` / `mac.host` from AppState, for the sidebar.
    @Published private(set) var macOnline = false
    @Published private(set) var macHost = "Mac"
    /// Rows of the kept pages: rebuilt into `pages` when the state changes.
    var layouts: [String: UiPageLayout] = [:]
    /// Rows of the server page `dock` (the Dock menu): asked on every connect, kept outside the page cache, and the
    /// server pushes it on every change (it never drops it from the watched pages).
    var dockLayout: UiPageLayout?
    /// The app's AppState copy (raw JSON, the server owns its shape) and its `rev`.
    let conditionState = ConditionState()
    var state: JSONValue?
    /// AppState for the Dock menu's `show` / `bind`.
    var appState: JSONValue? { state }
    var stateRev = 0
    /// Render generation per page: a slower render of older input never replaces a newer one.
    var renders: [String: Int] = [:]
    private var renderGeneration = 0
    /// The raw line of the last page, for `--perf` (replays it as the server's echo).
    var lastPageLine: Data?
    let link = SocketLink(path: ServerLauncher.socketPath)
    private let dataSources = DataSources()
    /// The page on screen: asked again after a reconnect (a restarted server knows nothing about it).
    var current: String?
    /// Opened pages, last at the end; older ones beyond `cachedPages` are dropped.
    var recent: [String] = []
    /// Pages of separate windows (`PageWindows`): asked like `current`, never dropped while their window is open.
    var watched: Set<String> = []
    let cachedPages = 24
    /// Opened routes of template pages (`memory-app/<key>`), last at the end: the page's layout comes once per page
    /// id and is filled with each route's params here (`instantiated`), into `pages[<route>]`.
    var routes: [String: UiRoute] = [:]
    var routeOrder: [String] = []
    let cachedRoutes = 8
    /// The route index and the pages as the server sent them (raw lines), for the Debug pages' `json` sources only.
    var rawShell: Data?
    var rawPages: [String: Data] = [:]
    /// Debug «Усе з сервера»: pages asked once more over the same `layout.get` line, only to be shown. Their answers are
    /// kept here (raw lines), never in `layouts` / `pages` / `rawPages`, so the cache of opened pages stays as it was.
    var fullWanted: Set<String> = []
    var fullPages: [String: Data] = [:]
    var fullMissing: Set<String> = []
    var timer: Timer?

    func bindDataSources() {
        dataSources.send = { [weak self] line in
            guard let self, self.origin == .socket, self.connected else { return }
            self.link.send(line)
        }
        dataSources.onChange = { [weak self] in
            guard let self, self.origin == .socket else { return }
            self.layouts.keys.forEach(self.render)
        }
    }

    func socketChanged(_ up: Bool) {
        connected = up
        guard up else { return }
        request()
        requestDock()
        if origin == .socket { dataSources.resync() }
        DebugReporter.shared.flush()
    }

    func render(_ key: String, layout: UiPageLayout) {
        let pageId = layout.id
        renderGeneration += 1
        let generation = renderGeneration
        renders[key] = generation
        let snapshot = state
        let usesData = origin == .socket
        let data = usesData ? dataSources.values : [:]
        Task { @MainActor [weak self] in
            let (result, requests) = await Task.detached(priority: .userInitiated) {
                (Result { try layout.renderNodes(state: snapshot, data: data) }, usesData ? layout.dataRequests() : [])
            }.value
            guard let self, self.renders[key] == generation, self.layouts[pageId] != nil else { return }
            if usesData, self.origin == .socket { self.dataSources.want(owner: key, requests) }
            switch result {
            case .success(let nodes):
                let next = UiPageContent(id: layout.id, rev: layout.rev, nodes: nodes)
                if self.pages[key] != next { self.pages[key] = next }
            case .failure(let error):
                let problem = "Сторінка не розібралась: \(error)"
                // Every state change renders again: report a failure once, not on each patch.
                if self.problem != problem { DebugReporter.shared.report(kind: "render.error", name: pageId, message: "\(error)") }
                self.problem = problem
            }
        }
    }

    func dropData(owner: String) {
        if origin == .socket { dataSources.drop(owner: owner) }
    }

    func applyData(_ reply: DataMessages.Value) {
        if origin == .socket { dataSources.apply(value: reply) }
    }

    func applyData(_ reply: DataMessages.NotModified) {
        if origin == .socket { dataSources.apply(notModified: reply) }
    }

    func applyData(_ reply: DataMessages.Stale) {
        if origin == .socket { dataSources.apply(stale: reply) }
    }

    func setState(_ next: JSONValue) {
        guard next != state else { return }
        state = next
        conditionState.value = next
        DebugReporter.shared.sync(next)
        let grant = Self.proofIn(next)
        if proof != grant { proof = grant }
        let online = AppStateJSON.read(next, "mac.online") == .bool(true)
        if macOnline != online { macOnline = online }
        if case .string(let host) = AppStateJSON.read(next, "mac.host"), macHost != host { macHost = host }
        layouts.keys.forEach(render)
    }

    /// The first `<module>.live.proof` object of the state, if the server has one.
    private static func proofIn(_ state: JSONValue) -> OwnerProof? {
        guard case .object(let root) = state else { return nil }
        for module in root.keys.sorted() {
            guard case .object(let grant)? = AppStateJSON.read(state, "\(module).live.proof"),
                  case .string(let action)? = grant["action"], case .string(let id)? = grant["id"] else { continue }
            return OwnerProof(module: module, action: action, id: id)
        }
        return nil
    }
}
