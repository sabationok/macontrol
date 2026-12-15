import Foundation

struct GuardCommand: Codable, Equatable {
    let run: String
    var args: [String]? = nil
}

struct GuardChange: Codable, Equatable {
    let key: String
    let title: String
    let up: [GuardCommand]
    let down: [GuardCommand]
    var timeout: String? = nil
}

struct GuardSnapshot: Codable, Equatable {
    let changes: [GuardChange]
    let timeout: Int
    let timeouts: [String: Int]
}

struct GuardLeaseRef: Codable, Equatable, Hashable {
    let key: String
    let lease: String
}

struct GuardApply: Decodable {
    struct Volume: Decodable {
        let up: Int
        let down: Int
    }

    let id: String
    let key: String
    let lease: String
    let until: String?
    let reapply: Bool?
    let completion: GuardEvent?
    let once: Bool?
    let transfer: Bool?
    let requires: GuardLeaseRef?
    let follow: Bool?
    let reusable: Bool?
    let volume: Volume?
    var ref: GuardLeaseRef { .init(key: key, lease: lease) }
}

struct GuardRelease: Decodable {
    let id: String
    let completion: GuardEvent?
    let key: String
    let lease: String
    let afterSeconds: Int?
    var ref: GuardLeaseRef { .init(key: key, lease: lease) }
}

struct GuardChangeEvent: Codable {
    let id: String
    let at: String
    let key: String
    let lease: String
    let title: String
    let event: String
    let reason: String
    let ok: Bool
    let error: String?
}

struct GuardLease: Codable {
    let ref: GuardLeaseRef
    var change: GuardChange
    var until: Date?
    var lastPing: Date
    var restoring: String?
    var failedRestore: Bool?
    var retryAt: Date?
    var volume: Int?
    var parent: GuardLeaseRef? = nil
    var reusable: Bool? = nil
    var deferredRelease: Date? = nil
    var once: Bool? = nil
    var legacyAwakeRev: Int? = nil
    var legacySleeperRev: Int? = nil
    /// Volume seen before `up` (for `volume.restore`); lives in the lease, so it survives a guard restart.
    var previousVolume: Int? = nil
    /// Failed down attempts of a shortcut-only failure (see `GuardEngine.restore`).
    var restoreAttempts: Int? = nil

    var json: [String: Any] {
        var data: [String: Any] = ["key": ref.key, "lease": ref.lease, "lastPing": IsoDate.string(lastPing)]
        if let until { data["until"] = IsoDate.string(until) }
        return data
    }
}

struct GuardLeaseCache: Codable {
    struct Finished: Codable {
        let ref: GuardLeaseRef
        let reason: String
        let error: String?
        let once: Bool?
    }

    var snapshot: GuardSnapshot?
    var leases: [GuardLease] = []
    var finished: [Finished] = []
    var pending: [GuardChangeEvent] = []
    var sessions: [GuardEvent] = []
    var importedLegacy: Bool? = nil
    /// Durable record of system values the guard itself changed from their default (`pmset.disablesleep` -> "1",
    /// `volume` -> "<set>:<previous>"). Only these may be put back by a reconcile; a hand-made change is never touched.
    var applied: [String: String]? = nil
}

func decodeLine<T: Decodable>(_ type: T.Type, _ data: [String: Any]) -> T? {
    guard let bytes = try? JSONSerialization.data(withJSONObject: data) else { return nil }
    return try? JSONDecoder().decode(type, from: bytes)
}

func jsonObject<T: Encodable>(_ value: T) -> [String: Any]? {
    guard let bytes = try? JSONEncoder().encode(value) else { return nil }
    return (try? JSONSerialization.jsonObject(with: bytes)) as? [String: Any]
}
