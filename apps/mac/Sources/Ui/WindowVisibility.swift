// TODO(cleanup): move to umbra-ui (Swift package, Feedback / utilities) and delete here once the lib ships it.
import AppKit
import SwiftUI

extension View {
    /// Reports whether the hosting window is on screen (not minimized, hidden or fully covered). Key status is the wrong
    /// signal: a window without focus is still visible. Endless animations and timelines pause on `false`.
    func onWindowVisibility(_ onChange: @escaping (Bool) -> Void) -> some View {
        background(WindowVisibilityProbe(onChange: onChange).frame(width: 0, height: 0).allowsHitTesting(false))
    }
}

private struct WindowVisibilityProbe: NSViewRepresentable {
    let onChange: (Bool) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onChange) }
    func makeNSView(context: Context) -> Probe { Probe(context.coordinator) }
    func updateNSView(_ nsView: Probe, context: Context) { context.coordinator.onChange = onChange }
    static func dismantleNSView(_ nsView: Probe, coordinator: Coordinator) { coordinator.attach(nil) }

    final class Coordinator {
        var onChange: (Bool) -> Void
        private var token: NSObjectProtocol?

        init(_ onChange: @escaping (Bool) -> Void) { self.onChange = onChange }

        func attach(_ window: NSWindow?) {
            if let token { NotificationCenter.default.removeObserver(token) }
            token = nil
            guard let window else { return }
            onChange(window.occlusionState.contains(.visible))
            token = NotificationCenter.default.addObserver(
                forName: NSWindow.didChangeOcclusionStateNotification, object: window, queue: .main
            ) { [weak self, weak window] _ in
                self?.onChange(window?.occlusionState.contains(.visible) ?? false)
            }
        }

        deinit { if let token { NotificationCenter.default.removeObserver(token) } }
    }

    final class Probe: NSView {
        private let coordinator: Coordinator
        init(_ coordinator: Coordinator) {
            self.coordinator = coordinator
            super.init(frame: .zero)
        }
        required init?(coder: NSCoder) { nil }
        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            coordinator.attach(window)
        }
    }
}
