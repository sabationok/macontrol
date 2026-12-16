import SwiftUI

/// «Порядок» of a list: a segmented control up to five options, a select above that.
struct SortPicker: View {
    let sorts: [UiItems.Sort]
    @Binding var selection: String

    var body: some View {
        // One clear control (owner, 2026-12-10), as `SortSelect` on the web: «Порядок» and each option with its
        // direction, ↓ for descending.
        let options = sorts.enumerated().map { Option($1.id ?? String($0), "\($1.label ?? $1.by) \($1.order == "desc" ? "↓" : "↑")") }
        Select("Порядок", selection: $selection, options: options, style: .menu).fixedSize()
    }
}
