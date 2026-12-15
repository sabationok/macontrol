import AppKit
import SwiftUI

/// How the macOS title bar looks.
/// - `.transparentTitlebar` (variant A): standard 28 pt title bar, transparent, in the backdrop's tones; the whole
///   layout starts below it.
/// - `.unifiedToolbar` (variant B, default): a `Layout.headerHeight` content band shared by the Umbra header
///   and the vertically centered traffic lights. The sidebar starts under the lights.
public enum WindowChrome: String, CaseIterable, Identifiable {
    case transparentTitlebar, unifiedToolbar
    public var id: String { rawValue }

    /// Height of the band reserved by the layout for the traffic lights.
    public var titlebarHeight: CGFloat {
        switch self {
        case .transparentTitlebar: 28
        case .unifiedToolbar: Layout.headerHeight
        }
    }

    /// Width taken by the traffic lights at the leading edge.
    public static let trafficLightsWidth: CGFloat = 78
}

public extension View {
    /// Gives the hosting window a transparent title bar, full-size content, and hidden title.
    /// The window stays opaque and toolbar-free so the Umbra header receives clicks.
    func umbraWindowChrome(_ chrome: WindowChrome) -> some View {
        background(WindowAccessor(chrome: chrome))
    }
}

enum WindowChromeApplier {
    @MainActor
    static func apply(to window: NSWindow) {
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.styleMask.insert(.fullSizeContentView)
        window.isMovableByWindowBackground = false
        // The window stays opaque: behind-window blending works in an opaque window, while a non-opaque one makes
        // the window server recompute its shadow and backdrop on activation (the glass blinks grey for two frames).
        window.titlebarSeparatorStyle = .none
        window.toolbar = nil
    }

    @MainActor
    static func positionTrafficLights(for chrome: WindowChrome, in window: NSWindow) {
        guard !window.styleMask.contains(.fullScreen), let content = window.contentView else { return }
        let contentTop = content.isFlipped ? content.bounds.minY : content.bounds.maxY
        let centerY = contentTop + (content.isFlipped ? 1 : -1) * chrome.titlebarHeight / 2
        let centerInWindow = content.convert(NSPoint(x: 0, y: centerY), to: nil)

        for type in [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton] {
            guard let button = window.standardWindowButton(type), let parent = button.superview else { continue }
            let center = parent.convert(centerInWindow, from: nil)
            let originY = center.y - button.frame.height / 2
            if button.frame.minY != originY {
                button.setFrameOrigin(NSPoint(x: button.frame.minX, y: originY))
            }
        }
    }
}

/// Applies the chrome when attached and keeps the traffic lights aligned as AppKit lays out the window.
private struct WindowAccessor: NSViewRepresentable {
    let chrome: WindowChrome

    func makeNSView(context: Context) -> AccessorView {
        let view = AccessorView()
        view.chrome = chrome
        return view
    }

    func updateNSView(_ view: AccessorView, context: Context) {
        view.chrome = chrome
        view.applyChrome()
    }

    final class AccessorView: NSView {
        var chrome: WindowChrome = .unifiedToolbar

        override func viewWillMove(toWindow newWindow: NSWindow?) {
            super.viewWillMove(toWindow: newWindow)
            if let window {
                NotificationCenter.default.removeObserver(self, name: nil, object: window)
            }
        }

        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            guard let window else { return }
            for name in [NSWindow.didResizeNotification, NSWindow.didExitFullScreenNotification,
                         NSWindow.didBecomeKeyNotification, NSWindow.didResignKeyNotification] {
                NotificationCenter.default.addObserver(
                    self, selector: #selector(windowDidChange(_:)), name: name, object: window
                )
            }
            DispatchQueue.main.async { [weak self] in
                guard self?.window === window else { return }
                self?.applyChrome()
            }
        }

        override func layout() {
            super.layout()
            positionTrafficLights()
        }

        func applyChrome() {
            guard let window else { return }
            WindowChromeApplier.apply(to: window)
            positionTrafficLights()
        }

        @objc private func windowDidChange(_ notification: Notification) {
            // Let AppKit finish its title bar layout before restoring the custom vertical position.
            DispatchQueue.main.async { [weak self] in self?.positionTrafficLights() }
        }

        private func positionTrafficLights() {
            guard let window else { return }
            WindowChromeApplier.positionTrafficLights(for: chrome, in: window)
        }
    }
}

/// Empty area that drags the window, for the header band that replaces the title bar.
public struct WindowDragArea: NSViewRepresentable {
    public init() {}

    public func makeNSView(context: Context) -> NSView { DragView() }
    public func updateNSView(_ nsView: NSView, context: Context) {}

    final class DragView: NSView {
        override var mouseDownCanMoveWindow: Bool { true }

        override func mouseDown(with event: NSEvent) {
            if event.clickCount == 2 {
                window?.performZoom(nil)
            } else {
                window?.performDrag(with: event)
            }
        }
    }
}
