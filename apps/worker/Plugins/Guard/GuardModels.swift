import Foundation

/// Поля старого кешу, потрібні для передачі вже застосованих змін до оренд.
struct LegacyGuardSnapshot: Decodable {
    struct Awake: Decodable {
        struct Shortcuts: Decodable {
            let start: String?
            let stop: String?
            let focusOn: String
            let focusOff: String
        }

        let until: String
        let shortcuts: Shortcuts?
    }

    struct Sleeper: Decodable {
        let sleepAt: String
    }

    let rev: Int
    let awake: Awake?
    let sleeper: Sleeper?
}

/// Що воркер зробив сам (contracts/src/worker.ts `GuardEvent`). Лежить у кеші, доки сервер не надішле `guardAck`.
struct GuardEvent: Codable {
    let rev: Int
    let id: String
    let at: String
    let session: String
    let event: String
    let reason: String
    let battery: Int?
    let thermal: String
    let ok: Bool
    let error: String?
    /// Хто зупинив (reason emergencyStop): процес команди з терміналу. Немає в кеші воркера до 0.5.0.
    var by: String? = nil

    var json: [String: Any] {
        var data: [String: Any] = [
            "rev": rev, "id": id, "at": at, "session": session, "event": event, "reason": reason,
            "battery": orNull(battery), "thermal": thermal, "ok": ok,
        ]
        if let error { data["error"] = error }
        if let by { data["by"] = by }
        return data
    }
}

func orNull(_ value: Any?) -> Any { value ?? NSNull() }

/// Дати контракту — ISO з мілісекундами (`Date.toISOString()` на сервері).
enum IsoDate {
    private static let withFraction: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter
    }()
    private static let plain = ISO8601DateFormatter()

    static func parse(_ text: String) -> Date? { withFraction.date(from: text) ?? plain.date(from: text) }
    static func string(_ date: Date) -> String { withFraction.string(from: date) }
}
