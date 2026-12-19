import SwiftUI

/// False while the timer's window is out of focus or hidden: animated digits change without their motion.
private struct SduiMotionKey: EnvironmentKey { static let defaultValue = true }

extension EnvironmentValues {
    var sduiMotion: Bool {
        get { self[SduiMotionKey.self] }
        set { self[SduiMotionKey.self] = newValue }
    }
}

/// Opens a page of the route index from a list row or an item card (`open`). `can` — the page is on this client;
/// pages of another scope (web-only templates) are not, and their rows stay plain.
struct SduiOpen {
    var can: (String) -> Bool = { _ in false }
    var open: (String) -> Void = { _ in }
}

private struct SduiOpenKey: EnvironmentKey { static let defaultValue = SduiOpen() }

extension EnvironmentValues {
    var sduiOpen: SduiOpen {
        get { self[SduiOpenKey.self] }
        set { self[SduiOpenKey.self] = newValue }
    }
}

/// True while a tab's content is on its first frame: heavy nodes (charts) draw a skeleton of their size instead.
private struct SduiSkeletonKey: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    var sduiSkeleton: Bool {
        get { self[SduiSkeletonKey.self] }
        set { self[SduiSkeletonKey.self] = newValue }
    }
}

/// True for the children of a section's card: a nested modal section is then a plain row of that card, with no section or panel of its own.
private struct SduiInSectionCardKey: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    var sduiInSectionCard: Bool {
        get { self[SduiInSectionCardKey.self] }
        set { self[SduiInSectionCardKey.self] = newValue }
    }
}
