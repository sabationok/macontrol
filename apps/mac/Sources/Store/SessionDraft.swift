import SwiftUI

/// Port of `web/src/sdui/session-draft.ts` (owner, 2026-12-10): rows with `target: .session` (the duration above
/// «Старт», the advanced settings) are not written to the server before the start and show no pending state. The
/// pick lives here; a button with `draft` («Старт», «Продовжити») takes its module's draft and sends it as the
/// action's `value`. One for the app: the page and the sheet share it.
@MainActor
final class SessionDraft: ObservableObject {
    static let shared = SessionDraft()

    fileprivate struct Key: Hashable {
        let module: String
        let key: String
        let power: UiSettingPower?
    }

    @Published private var changes: [Key: UiSettingChange] = [:]

    private static func key(_ ref: UiSettingRef) -> Key { Key(module: ref.module, key: ref.key, power: ref.power) }

    /// The row writes to the draft, not to the server.
    static func holds(_ ref: UiSettingRef?) -> Bool { ref?.target == .session }

    func set(_ ref: UiSettingRef, _ value: UiScalar) {
        changes[Self.key(ref)] = UiSettingChange(ref, value)
    }

    func value(_ ref: UiSettingRef) -> UiScalar? { changes[Self.key(ref)]?.value }

    /// The whole draft as it is now: a modal takes it on open, «Скасувати» puts it back with `reset`.
    struct Snapshot { fileprivate let changes: [Key: UiSettingChange] }

    func snapshot() -> Snapshot { Snapshot(changes: changes) }

    /// Whether anything changed since the snapshot (a modal's unsaved choices).
    func differs(from snapshot: Snapshot) -> Bool { changes != snapshot.changes }

    /// «Скасувати» / Escape in a modal: every choice made since it opened is dropped.
    func reset(_ snapshot: Snapshot) {
        if changes != snapshot.changes { changes = snapshot.changes }
    }

    /// The module's draft for `UiEvent.action(value:)`; gone after the call (the server's state shows the values).
    func take(_ module: String) -> [UiSettingChange] {
        let taken = changes.filter { $0.key.module == module }
        guard !taken.isEmpty else { return [] }
        taken.keys.forEach { changes.removeValue(forKey: $0) }
        return Array(taken.values)
    }
}
