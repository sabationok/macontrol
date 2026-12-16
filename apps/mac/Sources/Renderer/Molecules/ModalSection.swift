import SwiftUI

/// `SectionBody` with `modal`: the head (title, badge, actions) and a button `open`; the content opens in a sheet over
/// the window, with «Готово». `locked` shows its hint under the head and greys the content in the sheet.
struct ModalSection: View {
    let node: UiSection
    let open: String
    let send: SendEvent
    @State private var shown = false
    /// The session draft when the modal opened: «Скасувати» and Escape put it back, «Готово» keeps the choices.
    @State private var opened: SessionDraft.Snapshot?
    @ObservedObject private var draft = SessionDraft.shared
    @EnvironmentObject private var runner: RunAction
    @Environment(\.umbra) private var theme

    /// The same section without its head and without the modal: what the sheet shows.
    private var inner: UiSection {
        var copy = node
        copy.modal = nil
        copy.collapsible = nil
        copy.title = nil
        copy.status = nil
        copy.badge = nil
        copy.actions = nil
        copy.footer = nil
        return copy
    }

    var body: some View {
        Section(node.title, footer: node.footer) {
            if let hint = node.locked?.hint { Note(hint) }
        } trailing: {
            HStack(spacing: 8) {
                if let s = node.status { Badge(s.label, tone: s.tone.umbra) }
                if let actions = node.actions, !actions.isEmpty { SectionActions(actions: actions, send: send) }
                Button(open) {
                    opened = SessionDraft.shared.snapshot()
                    shown = true
                }
                .buttonStyle(.umbra(size: .small))
            }
        }
        .sheet(isPresented: $shown) {
            // Zones (owner, 2026-12-10): header with the title and the server's badge, the rows (sized to them, up to
            // 560 pt, then they scroll), footer «Скасувати» | «Готово».
            // «Скасувати», Escape and close share one path; with unsaved choices it asks first (owner, 2026-12-10).
            Modal(node.title ?? open, width: 520, cancel: "Скасувати", confirmDiscard: true,
                  dirty: opened.map(draft.differs(from:)) ?? false, onClose: cancel) {
                if let badge = node.badge { Badge(badge.label, tone: badge.tone.umbra) }
            } content: {
                SectionNode(node: inner, send: send)
            } actions: {
                Button("Готово") { shown = false }.buttonStyle(.umbra(.accent))
            }
            // The glass is the modal's own background (Umbra `Modal`); the sheet itself stays clear.
            .presentationBackground(.clear)
            .environment(\.umbra, theme)
            .environmentObject(runner)
            // A confirm or a form from an action inside the sheet shows here, over the sheet, not behind it.
            .environment(\.runActionNested, true)
            .runActionDialog(runner)
        }
        .onChange(of: shown) { runner.sheet(opened: $0) }
        .onDisappear { if shown { runner.sheet(opened: false) } }
    }

    private func cancel() {
        if let opened { SessionDraft.shared.reset(opened) }
        shown = false
    }
}
