import Foundation

/// Дія чи спостереження воркера під час Awake (contracts/src/worker.ts `WorkerNotice`). Без кешу й підтвердження:
/// без сервера губиться.
struct WorkerNotice {
    let kind: String
    let reading: GuardReading
    var ok = true
    var error: String?
    var name: String?

    var json: [String: Any] {
        var data: [String: Any] = [
            "at": IsoDate.string(Date()), "kind": kind, "battery": orNull(reading.power.percent),
            "power": reading.source, "thermal": reading.thermal, "ok": ok,
        ]
        if let error { data["error"] = error }
        if let name { data["name"] = name }
        return data
    }
}
