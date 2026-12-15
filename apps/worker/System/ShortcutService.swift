import Foundation

/// Скорочення власника з «Команд» (`shortcuts run`). Блокує, доки скорочення не скінчиться.
enum ShortcutService {
    /// nil — успіх, інакше текст помилки.
    static func run(_ name: String, timeout: TimeInterval? = nil) -> String? {
        let result = Shell.run("/usr/bin/shortcuts", ["run", name], timeout: timeout)
        return result.succeeded ? nil : "shortcut «\(name)» failed: \(result.output.trimmingCharacters(in: .whitespacesAndNewlines))"
    }
}
