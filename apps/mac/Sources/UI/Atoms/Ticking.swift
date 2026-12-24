// TEMP umbra shim — target: Umbra/Atoms/Ticking
import SwiftUI

/// `useNow`: redraws every `interval` seconds while `active` and the window is on screen, like the web hook's
/// interval. A hidden, minimized or covered window stops the clock (swiftui skill, rule 8); it catches up on the next
/// tick when shown. Out of focus (the app is not active or the window is not key, owner 2026-12-10: a window off to the
/// side with the glass at zero opacity kept animating) the clock still ticks at most once a second, but `motion` is off:
/// the flip and wheel digits jump without their animation. Full motion comes back with the focus.
struct Ticking<Content: View>: View {
    let active: Bool
    var interval: TimeInterval = 1
    @ViewBuilder let content: (Date) -> Content
    @State private var visible = true
    @Environment(\.controlActiveState) private var activeState

    var body: some View {
        // One TimelineView whose schedule pauses, not an `if` between a TimelineView and a plain view: a branch swap
        // gives the content a new identity, so every return to the window (occlusion → visible) rebuilt it and the
        // page blinked once.
        // Rows without a countdown get no timeline and no probe: a page is mostly such rows, and each probe's state
        // flipped on every return to the window.
        if active {
            TimelineView(.periodic(from: .now, by: interval).paused(!visible)) { ctx in content(ctx.date) }
                .environment(\.sduiMotion, visible && activeState == .key)
                .onWindowVisibility { visible = $0 }
        } else {
            content(.now)
        }
    }
}

private struct PausableSchedule: TimelineSchedule {
    let base: PeriodicTimelineSchedule
    let paused: Bool

    func entries(from startDate: Date, mode: TimelineScheduleMode) -> AnyIterator<Date> {
        if paused { return AnyIterator([startDate].makeIterator()) }
        var inner = base.entries(from: startDate, mode: mode).makeIterator()
        return AnyIterator { inner.next() }
    }
}

private extension PeriodicTimelineSchedule {
    /// One entry and no more while paused; the periodic schedule again once resumed.
    func paused(_ paused: Bool) -> PausableSchedule { PausableSchedule(base: self, paused: paused) }
}
