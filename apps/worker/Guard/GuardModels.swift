import Foundation

/// Знімок охорони від сервера (contracts/src/worker.ts `WorkerGuard`). Codable — для розбору і кешу на диску;
/// на дріт іде `json`, де порожні частини — явний null, як у контракті.
struct WorkerGuard: Codable, Equatable {
    struct DisplayOff: Codable, Equatable {
        let ac: Int?
        let battery: Int?

        var json: [String: Any] { ["ac": orNull(ac), "battery": orNull(battery)] }
    }

    /// Назви скорочень з «Команд», які запускає воркер.
    struct Shortcuts: Codable, Equatable {
        let start: String?
        let stop: String?
        let focusOn: String
        let focusOff: String

        var json: [String: Any] {
            ["start": orNull(start), "stop": orNull(stop), "focusOn": focusOn, "focusOff": focusOff]
        }
    }

    struct Awake: Codable, Equatable {
        let until: String
        let batteryStop: Int?
        let thermalStop: String?
        /// Немає в кеші воркера 0.3.0.
        let displayOff: DisplayOff?
        /// Немає в кеші воркера 0.3.0: тоді блокуємо, як за замовчуванням.
        let lockOnLidClose: Bool?
        /// Немає в кеші старого воркера: тоді не попереджаємо.
        let batteryWarn: Int?
        /// Немає в кеші старого воркера: тоді скорочень не запускаємо.
        let shortcuts: Shortcuts?

        var json: [String: Any] {
            ["until": until, "batteryStop": orNull(batteryStop), "thermalStop": orNull(thermalStop),
             "displayOff": (displayOff ?? DisplayOff(ac: nil, battery: nil)).json, "lockOnLidClose": lockOnLidClose ?? true, "batteryWarn": orNull(batteryWarn),
             "shortcuts": orNull(shortcuts?.json)]
        }
    }

    struct Sleeper: Codable, Equatable {
        let sleepAt: String
        let earlyBattery: Int?
        let earlyHeat: String?

        var json: [String: Any] { ["sleepAt": sleepAt, "earlyBattery": orNull(earlyBattery), "earlyHeat": orNull(earlyHeat)] }
    }

    let rev: Int
    var awake: Awake?
    var sleeper: Sleeper?

    var isActive: Bool { awake != nil || sleeper != nil }
    var json: [String: Any] { ["rev": rev, "awake": orNull(awake?.json), "sleeper": orNull(sleeper?.json)] }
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
