import Foundation

extension ServerConnection {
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
                for route in dropped { forgetRoute(route) }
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

    func forget(_ pageId: String) {
        for (route, info) in routes where info.pageId == pageId {
            forgetRoute(route)
        }
        routeOrder.removeAll { routes[$0] == nil }
        pages[pageId] = nil
        layouts[pageId] = nil
        rawPages[pageId] = nil
        renders[pageId] = nil
        stale.remove(pageId)
        dropData(owner: pageId)
    }

    private func forgetRoute(_ route: String) {
        routes[route] = nil
        pages[route] = nil
        renders[route] = nil
        dropData(owner: route)
    }

    /// The Debug pages' sources: this client's copy of the state, the route index and the loaded pages.
    var debugSources: SduiDebugSources {
        SduiDebugSources(state: { [weak self] in self?.state },
                         index: { [weak self] in self?.rawShell.flatMap(Self.data(of:)) },
                         pages: { [weak self] in
                             guard let self, !self.rawPages.isEmpty else { return nil }
                             return .object(self.rawPages.compactMapValues(Self.data(of:)))
                         },
                         fetchAll: { [weak self] in self?.fetchAllPages() },
                         fetched: { [weak self] in
                             guard let self else { return .init() }
                             let total = self.shell?.pages.count ?? 0
                             return .init(pages: self.fullPages.compactMapValues(Self.data(of:)),
                                          done: self.fullPages.count + self.fullMissing.count, total: total)
                         })
    }

    /// Debug «Усе з сервера»: asks every page of the index again, one answer per page, kept apart from the opened pages.
    func fetchAllPages() {
        fullPages = [:]
        fullMissing = []
        fullWanted = []
        (shell?.pages ?? []).forEach { requestFull($0.id) }
    }

    /// `data` of a server line as plain JSON.
    private static func data(of line: Data) -> JSONValue? {
        guard case .object(let message)? = try? JSONDecoder().decode(JSONValue.self, from: line) else { return nil }
        return message["data"]
    }

    /// Rows + the current state → render nodes, off the main thread (dates and charts are parsed there). A template
    /// page renders once per opened route too, filled with that route's params.
    func render(_ pageId: String) {
        guard let base = layouts[pageId] else { return }
        let targets = [(pageId, [String: String]())] + routes.filter { $0.value.pageId == pageId }.map { ($0.key, $0.value.params) }
        for (key, params) in targets {
            render(key, layout: base.instantiated(params))
        }
    }
}
