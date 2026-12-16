import SwiftUI

/// `TileNode`: label (with the unit next to it), big number and, when the server gave one, the change against the
/// previous period.
struct TileNode: View {
    let node: UiRow

    var body: some View {
        Tile(value: node.value ?? "—", label: node.label, compare: node.compare.map {
            Compare(deltaPct: $0.deltaPct, previous: $0.previous, goodWhen: $0.goodWhen.map { $0 == .up ? .up : .down })
        }, unit: node.unit)
    }
}
