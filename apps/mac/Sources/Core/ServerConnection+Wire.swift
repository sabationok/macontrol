import Foundation

extension ServerConnection {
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
    enum Incoming {
        case shell(UiShell)
        case page(UiPageLayout)
        case notModified
        case notFound(String)
        case stateFull(StateFullMessage)
        case statePatch(StatePatchMessage)
        case notify(UiNotify)
        case updated(pageId: String, rev: String, auto: Bool)
        case dataValue(DataMessages.Value)
        case dataNotModified(DataMessages.NotModified)
        case dataStale(DataMessages.Stale)
    }

    func send(_ event: UiEvent) {
        let correlationId = DebugReporter.correlationId()
        guard !write(event, correlationId: correlationId) else { return }
        DebugReporter.shared.report(kind: "send.failed", name: "event", correlationId: correlationId,
                                    message: connected ? "Запис у сокет не вдався" : "Немає звʼязку з сервером")
    }

    /// One event line; false — it did not go out.
    @discardableResult
    func write(_ event: UiEvent, correlationId: String?) -> Bool {
        guard let encoded = try? JSONEncoder().encode(event),
              case .object(var data)? = try? JSONDecoder().decode(JSONValue.self, from: encoded) else { return false }
        if let correlationId { data["correlationId"] = .string(correlationId) }
        guard let line = try? JSONEncoder().encode(Outgoing(data: .object(data))) else { return false }
        return link.send(line)
    }

    func request() {
        if let current { request(current) }
        watched.subtracting([current].compactMap { $0 }).forEach(request)
    }

    func request(_ pageId: String) {
        guard origin == .socket,
              let data = try? JSONEncoder().encode(LayoutGet(data: .init(pageId: pageId, ifRev: pages[pageId]?.rev))) else { return }
        link.send(data)
    }

    /// A page for the Debug «Усе з сервера»: always the whole page (no `ifRev`), the answer goes to `fullPages`.
    func requestFull(_ pageId: String) {
        guard origin == .socket, connected,
              let data = try? JSONEncoder().encode(LayoutGet(data: .init(pageId: pageId, ifRev: nil))) else { return }
        fullWanted.insert(pageId)
        link.send(data)
    }

    /// The Dock menu page, with the `rev` the app has.
    func requestDock() {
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
    nonisolated static func decode(_ line: Data) -> Result<Incoming, Error>? {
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
        case "data.value":
            return Result { .dataValue(try JSONDecoder().decode(Payload<DataMessages.Value>.self, from: line).data) }
        case "data.notModified":
            return Result { .dataNotModified(try JSONDecoder().decode(Payload<DataMessages.NotModified>.self, from: line).data) }
        case "data.stale":
            return Result { .dataStale(try JSONDecoder().decode(Payload<DataMessages.Stale>.self, from: line).data) }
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

    func askState() {
        guard origin == .socket, let data = try? JSONEncoder().encode(StateGet()) else { return }
        link.send(data)
    }

    /// `launch: false` waits for the running server without starting it (scripted snapshots).
    func start(launch: Bool = true) {
        DebugReporter.shared.sender = { [weak self] event in self?.write(event, correlationId: nil) ?? false }
        bindDataSources()
        // Decoding a page runs on the socket's thread, not the main one.
        link.onLine = { [weak self] line in
            guard let decoded = Self.decode(line) else { return }
            Task { @MainActor in self?.apply(decoded, line: line) }
        }
        link.onState = { [weak self] up in
            Task { @MainActor in self?.socketChanged(up) }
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
}
