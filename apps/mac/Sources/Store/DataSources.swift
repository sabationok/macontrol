import Foundation

@MainActor
final class DataSources {
    var send: (Data) -> Void = { _ in }
    var onChange: () -> Void = {}
    private(set) var values: [String: JSONValue] = [:]

    private var owners: [String: [String: DataRequest]] = [:]
    private var requests: [String: DataRequest] = [:]
    private var revs: [String: String] = [:]
    private var pending: Set<String> = []
    private var refreshAfterReply: Set<String> = []

    func want(owner: String, _ requests: [DataRequest]) {
        var wanted: [String: DataRequest] = [:]
        for request in requests { wanted[request.key] = request }
        guard Set(wanted.keys) != Set(owners[owner, default: [:]].keys) else { return }
        owners[owner] = wanted.isEmpty ? nil : wanted
        updateRequests()
    }

    func drop(owner: String) {
        guard owners.removeValue(forKey: owner) != nil else { return }
        updateRequests()
    }

    func apply(value reply: DataMessages.Value) {
        let key = DataRequest(source: reply.source, query: reply.query ?? [:]).key
        guard requests[key] != nil else { return }
        let changed = values[key] != reply.value
        values[key] = reply.value
        revs[key] = reply.rev
        didReply(key)
        if changed { onChange() }
    }

    func apply(notModified reply: DataMessages.NotModified) {
        let key = DataRequest(source: reply.source, query: reply.query ?? [:]).key
        guard values[key] != nil, revs[key] == reply.rev else { return }
        didReply(key)
    }

    func apply(stale reply: DataMessages.Stale) {
        for (key, request) in requests where request.source == reply.source {
            // Відповідь не має id запиту. Дочекатися її, перш ніж оновити той самий ключ.
            if pending.contains(key) {
                refreshAfterReply.insert(key)
            } else {
                fetch(key, request)
            }
        }
    }

    func resync() {
        pending.removeAll()
        refreshAfterReply.removeAll()
        watch(Set(requests.values.map(\.source)), subscribe: true)
        for (key, request) in requests { fetch(key, request) }
    }

    private func updateRequests() {
        let previousSources = Set(requests.values.map(\.source))
        var kept: [String: DataRequest] = [:]
        for list in owners.values {
            kept.merge(list) { existing, _ in existing }
        }
        for key in requests.keys where kept[key] == nil {
            values[key] = nil
            revs[key] = nil
            pending.remove(key)
            refreshAfterReply.remove(key)
        }
        requests = kept
        let sources = Set(kept.values.map(\.source))
        watch(previousSources.subtracting(sources), subscribe: false)
        watch(sources.subtracting(previousSources), subscribe: true)
        for (key, request) in kept where values[key] == nil && !pending.contains(key) {
            fetch(key, request)
        }
    }

    private func fetch(_ key: String, _ request: DataRequest) {
        guard let line = DataMessages.get(request, ifRev: revs[key]) else { return }
        pending.insert(key)
        send(line)
    }

    private func didReply(_ key: String) {
        pending.remove(key)
        if refreshAfterReply.remove(key) != nil, let request = requests[key] { fetch(key, request) }
    }

    private func watch(_ sources: Set<String>, subscribe: Bool) {
        let sorted = sources.sorted()
        let batchSize = 64 // Ліміт data.watch / data.unwatch на сервері.
        for start in stride(from: 0, to: sorted.count, by: batchSize) {
            let batch = Array(sorted[start..<min(start + batchSize, sorted.count)])
            if let line = DataMessages.watch(batch, subscribe: subscribe) { send(line) }
        }
    }
}
