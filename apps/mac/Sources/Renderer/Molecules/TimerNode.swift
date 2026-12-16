import SwiftUI

/// `.u-big`: countdown (or value), a progress bar while it runs, the caption. The colour goes from green to red by
/// the share of time left (`color-mix(ok, danger)`); without a countdown it is the node's tone.
/// The timer: picks nothing itself. `TimerModel.make` computes what to draw from the resolved source, the session
/// draft (the duration row before «Старт») and the clock; this view renders it and runs the sound toy.
struct TimerNode: View {
    let node: UiTimer
    @Environment(\.controlActiveState) private var activeState
    @ObservedObject private var draft = SessionDraft.shared
    @ObservedObject private var clock = ServerClock.shared
    @AppStorage(TimerPrefs.styleKey) private var style = TimerPrefs.initialStyle
    @AppStorage(TimerPrefs.soundKey) private var sound = TimerSoundKind.off
    @AppStorage(TimerPrefs.secondsKey) private var seconds = 30
    @AppStorage(TimerPrefs.volumeKey) private var volume = 45.0
    /// The sound toy: hover or click starts `seconds` of ticking, another click stops it.
    @State private var listenUntil: Date?

    var body: some View {
        let schedule = TimerModel.schedule(node)
        let picked = node.source?.draft.flatMap { draft.value($0) }
        Ticking(active: schedule.active, interval: schedule.interval) { now in
            let model = TimerModel.make(node, draft: picked, now: clock.now(now)).noted(schedule.active ? clock.note : nil)
            TimerView(model: model, style: style, listening: listening(now), reserve: node.sources?.isEmpty == false)
                .contentShape(Rectangle())
                .onHover { inside in if inside { listen(model) } }
                .onTapGesture { if listening(.now) { listenUntil = nil } else { listen(model) } }
                .onChange(of: model.text) {
                    if let until = listenUntil, Date() < until { TimerSound.shared.play(sound, volume: volume / 100) }
                }
        }
        // The window lost focus: stop now instead of after `seconds`.
        .onChange(of: activeState) { if activeState == .inactive { listenUntil = nil } }
    }

    private func listening(_ now: Date) -> Bool {
        sound != .off && (listenUntil.map { $0 > now } ?? false)
    }

    private func listen(_ model: TimerModel) {
        guard sound != .off, model.ticking else { return }
        listenUntil = Date().addingTimeInterval(TimeInterval(seconds))
    }
}
