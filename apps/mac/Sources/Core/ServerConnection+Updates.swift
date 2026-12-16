import Foundation

extension ServerConnection {
    func apply(_ decoded: Result<Incoming, Error>, line: Data) {
        switch decoded {
        case .success(.shell(let next)):
            rawShell = line
            if shell != next { shell = next }
            problem = nil
        case .success(.page(let next)) where next.id == DockMenu.pageId:
            dockLayout = next
        case .success(.page(let next)):
            if fullWanted.remove(next.id) != nil { fullPages[next.id] = line }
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
            if fullWanted.remove(pageId) != nil { fullMissing.insert(pageId) }
            pages[pageId] = nil
            layouts[pageId] = nil
            rawPages[pageId] = nil
            missing.insert(pageId)
            dropData(owner: pageId)
            for (route, info) in routes where info.pageId == pageId { dropData(owner: route) }
        case .success(.dataValue(let reply)):
            applyData(reply)
        case .success(.dataNotModified(let reply)):
            applyData(reply)
        case .success(.dataStale(let reply)):
            applyData(reply)
        case .success(.stateFull(let full)):
            ServerClock.shared.sample(full.serverTime)
            stateRev = full.rev
            setState(full.state)
            PendingControl.updates.send(nil)
        case .success(.statePatch(let patch)):
            ServerClock.shared.sample(patch.serverTime)
            // A gap or a patch before any full state: ask the whole state again.
            guard let current = state, patch.rev == stateRev + 1 else { return askState() }
            stateRev = patch.rev
            guard !patch.ops.isEmpty else { return }
            guard let next = AppStateJSON.apply(current, patch.ops) else { return askState() }
            setState(next)
            PendingControl.updates.send(Set(patch.ops.compactMap { $0.path.split(separator: ".").first.map(String.init) }))
        case .success(.notify(let notify)):
            if notify.kind == .error { PendingControl.updates.send(nil) }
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
