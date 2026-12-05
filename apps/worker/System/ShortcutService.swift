import Foundation

/// Скорочення власника з «Команд» (`shortcuts run`). Блокує, доки скорочення не скінчиться.
enum ShortcutService {
    /// nil — успіх, інакше текст помилки.
    static func run(_ name: String) -> String? {
        let result = Shell.run("/usr/bin/shortcuts", ["run", name])
        return result.succeeded ? nil : "shortcut «\(name)» failed: \(result.output.trimmingCharacters(in: .whitespacesAndNewlines))"
    }
}
