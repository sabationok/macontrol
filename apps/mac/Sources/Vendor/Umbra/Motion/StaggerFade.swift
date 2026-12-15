import SwiftUI

/// The page block a part belongs to, set by the page renderer on a section; `Section` and `Panel` read it to
/// fade their head, rows and footer one after another. nil: no staggering (anywhere outside a page's top level).
private struct StaggerBlockKey: EnvironmentKey { static let defaultValue: Int? = nil }

extension EnvironmentValues {
    var staggerBlock: Int? {
        get { self[StaggerBlockKey.self] }
        set { self[StaggerBlockKey.self] = newValue }
    }
}

/// @ui StaggerFade — a block or a row of it fades in (opacity only) once, when it first appears.
/// @spec `index` is the page block (0.14 s per index, capped at the fifth), `row` the part inside it (0.035 s per
///       row: head 0, panel rows 1...8, footer 9). 0.22 s fade. Plays once per view identity, so a state patch that
///       keeps the view never replays it. Off under Reduce Motion. A single transition, nothing loops. The page
///       renderer fades whole blocks (`.staggerFade`) or hands a section its block (`.staggerBlock`), whose
///       `Section` head / footer and `Panel` rows then fade after it; never applied per node.
/// @keywords fade, appear, stagger, row by row, page open, поява, плавна поява
public struct StaggerFade: ViewModifier {
    private let index: Int
    private let row: Int
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    public init(index: Int, row: Int = 0) {
        self.index = index
        self.row = row
    }

    public func body(content: Content) -> some View {
        content
            .opacity(shown || reduceMotion ? 1 : 0)
            .onAppear {
                guard !shown, !reduceMotion else { return }
                let delay = 0.14 * Double(min(index, 5)) + 0.035 * Double(min(row, 9))
                withAnimation(.easeOut(duration: 0.22).delay(delay)) { shown = true }
            }
    }
}

public extension View {
    /// Fades the view in once on its first appearance; `index` staggers the blocks of a page, `row` the parts of one.
    func staggerFade(index: Int, row: Int = 0) -> some View {
        modifier(StaggerFade(index: index, row: row))
    }

    /// Marks this view as the page block `index` whose `Section` head / footer and `Panel` rows fade one by one.
    func staggerBlock(_ index: Int) -> some View {
        environment(\.staggerBlock, index)
    }
}

/// Fades `content` as part `row` of the current block, or leaves it alone outside one.
public struct StaggerPart: ViewModifier {
    private let block: Int?
    private let row: Int

    public init(block: Int?, row: Int) {
        self.block = block
        self.row = row
    }

    public func body(content: Content) -> some View {
        if let block { content.staggerFade(index: block, row: row) } else { content }
    }
}
