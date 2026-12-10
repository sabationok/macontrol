import Foundation

enum LayoutOrigin { case socket, file }

/// The app's only state: the route index the server pushed, the pages it has, and whether the socket is up. The page
/// on screen is asked with `{"type":"layout.get","data":{pageId,ifRev}}`; the server answers with that page (or
/// `layout.notModified`) and never pushes pages by itself. When an open page's structure changes the server sends
/// `layout.updated {pageId, rev, auto}`: with `auto` the app asks the page again, otherwise it marks it `stale` and
/// the page shows «Оновити». Clicks go back as `{"type":"event","data":UiEvent}`. The app owns no session logic.
/// AppState comes on the same socket: `state.full` on connect, then `state.patch` with `rev` +1 (a gap → `state.get`).
/// A state change rebuilds the kept pages' nodes from their rows (`show` / `bind`), the layout is not asked again.
/// `notify` lines are the server's toasts.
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
    @Published private(set) var stale: Set<String> = []
    /// `system.online` / `system.host` from AppState, for the sidebar.
    /// The owner's Touch ID grant (`live.<module>.proof`) the server last issued; nil once used or expired.
    @Published private(set) var proof: OwnerProof?
    @Published private(set) var macOnline = false
    @Published private(set) var macHost = "Mac"
    /// Rows of the kept pages: rebuilt into `pages` when the state changes.
    private var layouts: [String: UiPageLayout] = [:]
    /// Rows of the server page `dock` (the Dock menu): asked on every connect, kept outside the page cache, and the
    /// server pushes it on every change (it never drops it from the watched pages).
    private(set) var dockLayout: UiPageLayout?
    /// The app's AppState copy (raw JSON, the server owns its shape) and its `rev`.
    private var state: JSONValue?
    /// AppState for the Dock menu's `show` / `bind`.
    var appState: JSONValue? { state }
    private var stateRev = 0
    /// Render generation per page: a slower render of older input never replaces a newer one.
    private var renders: [String: Int] = [:]
    /// The raw line of the last page, for `--perf` (replays it as the server's echo).
    private(set) var lastPageLine: Data?
    private let link = SocketLink(path: ServerLauncher.socketPath)
    /// The page on screen: asked again after a reconnect (a restarted server knows nothing about it).
    private var current: String?
    /// Opened pages, last at the end; older ones beyond `cachedPages` are dropped.
    private var recent: [String] = []
    /// Pages of separate windows (`PageWindows`): asked like `current`, never dropped while their window is open.
    private var watched: Set<String> = []
    private let cachedPages = 24
    /// Opened routes of template pages (`memory-app/<key>`), last at the end: the page's layout comes once per page
    /// id and is filled with each route's params here (`instantiated`), into `pages[<route>]`.
    private var routes: [String: UiRoute] = [:]
    private var routeOrder: [String] = []
    private let cachedRoutes = 8
    /// The route index and the pages as the server sent them (raw lines), for the Debug pages' `json` sources only.
    private var rawShell: Data?
    private var rawPages: [String: Data] = [:]

    private struct Envelope: Decodable { let type: String }
    private struct Payload<T: Decodable>: Decodable { let data: T }
    private struct PageRef: Decodable { let pageId: String }
    private struct LayoutUpdated: Decodable { let pageId: String; let rev: String; let auto: Bool }
    /// An event with its correlation id (`data.correlationId`): the server writes it into its Debug journal.
    private struct Outgoing: Encodable { let type = "event"; let data: JSONValue }
    private struct StateGet: Encodable { let type = "state.get"; let data: [String: String] = [:] }
    private struct LayoutGet: Encodable {
        struct Request: Encodable { let pageId: String; let ifRev: String? }
        let type = "layout.get"
        let data: Request
    }
    /// A server line, decoded off the main thread.
    private enum Incoming {
        case shell(UiShell)
        case page(UiPageLayout)
        case notModified
        case notFound(String)
        case stateFull(StateFullMessage)
        case statePatch(StatePatchMessage)
        case notify(UiNotify)
        case updated(pageId: String, rev: String, auto: Bool)
    }
    private var timer: Timer?

    /// `launch: false` only reads (scripted snapshots): it never starts a server, it waits for the running one. The
    /// only line it sends is `layout.get` for the page it draws.
    func start(launch: Bool = true) {
        DebugReporter.shared.sender = { [weak self] event in self?.write(event, correlationId: nil) ?? false }
        // Decoding a page runs on the socket's thread, not the main one.
        link.onLine = { [weak self] line in
            guard let decoded = Self.decode(line) else { return }
            Task { @MainActor in self?.apply(decoded, line: line) }
        }
        link.onState = { [weak self] up in
            Task { @MainActor in
                self?.connected = up
                if up {
                    self?.request()
                    self?.requestDock()
                    DebugReporter.shared.flush()
                }
            }
        }
        link.onConnectFailed = { [weak self] in
            guard launch else { return }
            let note = ServerLauncher.launchIfNeeded()
            Task { @MainActor in self?.launchNote = note }
        }
        link.start()
        guard launch else { return }
        timer = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in
            let note = ServerLauncher.checkRunning()
            Task { @MainActor in if self?.launchNote != note { self?.launchNote = note } }
        }
    }

    /// Snapshot only: `{"shell": UiShell, "pages": {"<id>": UiPageLayout}}` from a file, no socket. Sends go nowhere.
    func load(file: String) {
        struct Snapshot: Decodable { let shell: UiShell; let pages: [String: UiPageLayout] }
        do {
            let snapshot = try UiLayoutDecoder.decoder.decode(Snapshot.self, from: Data(contentsOf: URL(fileURLWithPath: file)))
            shell = snapshot.shell
            pages = try snapshot.pages.mapValues { UiPageContent(id: $0.id, rev: $0.rev, nodes: try $0.renderNodes()) }
            connected = true
            origin = .file
        } catch {
            problem = "Знімок з файлу не розібрався: \(error)"
        }
    }

    /// The page on screen: asked from the server with the `rev` the app has; the answer replaces it if it changed.
    /// A template page (`UiPageInfo.params`) also gives its `route` and `params`: its content is `pages[route]`.
    func open(_ pageId: String, route: String? = nil, params: [String: String] = [:]) {
        if let route, !params.isEmpty, routes[route] == nil {
            routes[route] = UiRoute(pageId: pageId, params: params)
            routeOrder.append(route)
            if routeOrder.count > cachedRoutes {
                let dropped = routeOrder.prefix(routeOrder.count - cachedRoutes)
                routeOrder.removeFirst(dropped.count)
                dropped.forEach { routes[$0] = nil; pages[$0] = nil; renders[$0] = nil }
            }
            if layouts[pageId] != nil { render(pageId) }
        }
        guard current != pageId else { return }
        current = pageId
        recent.removeAll { $0 == pageId }
        recent.append(pageId)
        if recent.count > cachedPages {
            let dropped = recent.prefix(recent.count - cachedPages)
            recent.removeFirst(dropped.count)
            dropped.filter { !watched.contains($0) }.forEach(forget)
        }
        request(pageId)
    }

    /// A page in its own window: asked now and after every reconnect, kept fresh by the server like the one on screen.
    func watch(_ pageId: String) {
        watched.insert(pageId)
        request(pageId)
    }

    func unwatch(_ pageId: String) {
        watched.remove(pageId)
    }

    /// «Оновити» on a page the server changed: ask it again.
    func reload(_ pageId: String) {
        request(pageId)
    }

    private func forget(_ pageId: String) {
        for (route, info) in routes where info.pageId == pageId {
            routes[route] = nil
            pages[route] = nil
            renders[route] = nil
        }
        routeOrder.removeAll { routes[$0] == nil }
        pages[pageId] = nil
        layouts[pageId] = nil
        rawPages[pageId] = nil
        renders[pageId] = nil
        stale.remove(pageId)
    }

    func send(_ event: UiEvent) {
        let correlationId = DebugReporter.correlationId()
        guard !write(event, correlationId: correlationId) else { return }
        DebugReporter.shared.report(kind: "send.failed", name: "event", correlationId: correlationId,
                                    message: connected ? "Запис у сокет не вдався" : "Немає звʼязку з сервером")
    }

    /// One event line; false — it did not go out.
    @discardableResult
    private func write(_ event: UiEvent, correlationId: String?) -> Bool {
        guard let encoded = try? JSONEncoder().encode(event),
              case .object(var data)? = try? JSONDecoder().decode(JSONValue.self, from: encoded) else { return false }
        if let correlationId { data["correlationId"] = .string(correlationId) }
        guard let line = try? JSONEncoder().encode(Outgoing(data: .object(data))) else { return false }
        return link.send(line)
    }

    /// The Debug pages' sources: this client's copy of the state, the route index and the loaded pages.
    var debugSources: SduiDebugSources {
        SduiDebugSources(state: { [weak self] in self?.state },
                         index: { [weak self] in self?.rawShell.flatMap(Self.data(of:)) },
                         pages: { [weak self] in
                             guard let self, !self.rawPages.isEmpty else { return nil }
                             return .object(self.rawPages.compactMapValues(Self.data(of:)))
                         })
    }

    /// `data` of a server line as plain JSON.
    private static func data(of line: Data) -> JSONValue? {
        guard case .object(let message)? = try? JSONDecoder().decode(JSONValue.self, from: line) else { return nil }
        return message["data"]
    }

    private func request() {
        if let current { request(current) }
        watched.subtracting([current].compactMap { $0 }).forEach(request)
    }

    private func request(_ pageId: String) {
        guard origin == .socket,
              let data = try? JSONEncoder().encode(LayoutGet(data: .init(pageId: pageId, ifRev: pages[pageId]?.rev))) else { return }
        link.send(data)
    }

    /// The Dock menu page, with the `rev` the app has.
    private func requestDock() {
        guard origin == .socket,
              let data = try? JSONEncoder().encode(LayoutGet(data: .init(pageId: DockMenu.pageId, ifRev: dockLayout?.rev))) else { return }
        link.send(data)
    }

    /// `--perf`: decode the last page again as if the server pushed it (the echo after a `.setting`), here on the
    /// main thread to time it. Returns the decode time in ms.
    func replayLast() -> Double {
        guard let line = lastPageLine else { return 0 }
        let t0 = PerfProbe.now()
        guard let decoded = Self.decode(line) else { return 0 }
        if case .success(.page(let layout)) = decoded { _ = try? layout.renderNodes(state: state) }
        let decodedIn = PerfProbe.now() - t0
        apply(decoded, line: line)
        return decodedIn
    }

    /// nil for a line the app does not read. Safe off the main thread.
    nonisolated private static func decode(_ line: Data) -> Result<Incoming, Error>? {
        guard let envelope = try? JSONDecoder().decode(Envelope.self, from: line) else { return nil }
        switch envelope.type {
        case "shell":
            return Result { .shell(try UiLayoutDecoder.decoder.decode(Payload<UiShell>.self, from: line).data) }
        case "layout.page":
            return Result { .page(try UiLayoutDecoder.decoder.decode(Payload<UiPageLayout>.self, from: line).data) }
        case "layout.notModified":
            return .success(.notModified)
        case "layout.notFound":
            return Result { .notFound(try JSONDecoder().decode(Payload<PageRef>.self, from: line).data.pageId) }
        case "state.full":
            return Result { .stateFull(try JSONDecoder().decode(Payload<StateFullMessage>.self, from: line).data) }
        case "state.patch":
            return Result { .statePatch(try JSONDecoder().decode(Payload<StatePatchMessage>.self, from: line).data) }
        case "notify":
            return Result { .notify(try JSONDecoder().decode(Payload<UiNotify>.self, from: line).data) }
        case "layout.updated":
            return Result {
                let updated = try JSONDecoder().decode(Payload<LayoutUpdated>.self, from: line).data
                return .updated(pageId: updated.pageId, rev: updated.rev, auto: updated.auto)
            }
        default:
            return nil
        }
    }

    private func apply(_ decoded: Result<Incoming, Error>, line: Data) {
        switch decoded {
        case .success(.shell(let next)):
            rawShell = line
            if shell != next { shell = next }
            problem = nil
        case .success(.page(let next)) where next.id == DockMenu.pageId:
            dockLayout = next
        case .success(.page(let next)):
            lastPageLine = line
            stale.remove(next.id)
            // Pushes for pages the app no longer keeps (watched on the server, dropped here) are ignored.
            // Pages of a separate window are only watched, never opened: they count as kept too.
            guard recent.contains(next.id) || watched.contains(next.id) || origin == .file else { return }
            layouts[next.id] = next
            rawPages[next.id] = line
            render(next.id)
            missing.remove(next.id)
            problem = nil
        case .success(.notModified):
            DebugReporter.shared.report(kind: "cache.hit", name: "layout.get")
        case .success(.notFound(let pageId)) where pageId == DockMenu.pageId:
            dockLayout = nil
        case .success(.notFound(let pageId)):
            pages[pageId] = nil
            layouts[pageId] = nil
            rawPages[pageId] = nil
            missing.insert(pageId)
        case .success(.stateFull(let full)):
            ServerClock.shared.sample(full.serverTime)
            stateRev = full.rev
            setState(full.state)
        case .success(.statePatch(let patch)):
            ServerClock.shared.sample(patch.serverTime)
            // A gap or a patch before any full state: ask the whole state again.
            guard let current = state, patch.rev == stateRev + 1 else { return askState() }
            stateRev = patch.rev
            guard !patch.ops.isEmpty else { return }
            guard let next = AppStateJSON.apply(current, patch.ops) else { return askState() }
            setState(next)
        case .success(.notify(let notify)):
            show(notify)
        case .success(.updated(let pageId, let rev, _)) where pageId == DockMenu.pageId:
            // The Dock menu is not on screen: always take the new one.
            if dockLayout?.rev != rev { requestDock() }
        case .success(.updated(let pageId, let rev, let auto)):
            guard pages[pageId]?.rev != rev else { return }
            if !(recent.contains(pageId) || watched.contains(pageId)) {
                forget(pageId) // not kept any more: the next open asks it anew
            } else if auto {
                request(pageId)
            } else {
                stale.insert(pageId)
            }
        case .failure(let error):
            problem = "Сторінка не розібралась: \(error)"
            DebugReporter.shared.report(kind: "render.error", name: "line", message: "\(error)")
        }
    }

    private func askState() {
        guard origin == .socket, let data = try? JSONEncoder().encode(StateGet()) else { return }
        link.send(data)
    }

    private func setState(_ next: JSONValue) {
        guard next != state else { return }
        state = next
        DebugReporter.shared.sync(next)
        let grant = Self.proofIn(next)
        if proof != grant { proof = grant }
        let online = AppStateJSON.read(next, "system.online") == .bool(true)
        if macOnline != online { macOnline = online }
        if case .string(let host) = AppStateJSON.read(next, "system.host"), macHost != host { macHost = host }
        layouts.keys.forEach(render)
    }

    /// The first `live.<module>.proof` object of the state, if the server has one.
    private static func proofIn(_ state: JSONValue) -> OwnerProof? {
        guard case .object(let root) = state, case .object(let live)? = root["live"] else { return nil }
        for (module, value) in live.sorted(by: { $0.key < $1.key }) {
            guard case .object(let node) = value, case .object(let grant)? = node["proof"],
                  case .string(let action)? = grant["action"], case .string(let id)? = grant["id"] else { continue }
            return OwnerProof(module: module, action: action, id: id)
        }
        return nil
    }

    /// Rows + the current state → render nodes, off the main thread (dates and charts are parsed there). A template
    /// page renders once per opened route too, filled with that route's params.
    private func render(_ pageId: String) {
        guard let base = layouts[pageId] else { return }
        let targets = [(pageId, [String: String]())] + routes.filter { $0.value.pageId == pageId }.map { ($0.key, $0.value.params) }
        for (key, params) in targets {
            render(key, layout: base.instantiated(params))
        }
    }

    private func render(_ key: String, layout: UiPageLayout) {
        let pageId = layout.id
        let generation = (renders[key] ?? 0) + 1
        renders[key] = generation
        let snapshot = state
        Task { @MainActor [weak self] in
            let result = await Task.detached(priority: .userInitiated) { Result { try layout.renderNodes(state: snapshot) } }.value
            guard let self, self.renders[key] == generation, self.layouts[pageId] != nil else { return }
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

    /// A server toast into the queue: 3.2 s (an error 6 s), at most three, as the web's `useToastQueue`.
    private func show(_ notify: UiNotify) {
        let kind: Toast.Kind = switch notify.kind {
        case .info: .info
        case .success: .success
        case .warning: .warning
        case .error: .error
        }
        let toast = Toast(kind: kind, title: notify.title, detail: notify.detail)
        toasts = Array(toasts.suffix(2)) + [toast]
        let seconds: Double = notify.kind == .error ? 6 : 3.2
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { [weak self] in
            self?.toasts.removeAll { $0.id == toast.id }
        }
    }
}
