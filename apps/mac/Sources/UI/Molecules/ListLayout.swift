// TEMP umbra shim — target: Umbra/Molecules/ListLayout
// TEMP app shim — target: Umbra `ListLayout(filters:actions:content:)` (swift-umbra-lib). TODO(cleanup): upstream it
// to the lib with the next batch, then delete this file.
import SwiftUI

/// A list block (`.u-list-layout`): one surface with a toolbar row on top — each filter is a label and a select,
/// the actions stand at the end of the same row — and the content under it, parted by a hairline.
struct ListLayout<Filters: View, Actions: View, Content: View>: View {
    @ViewBuilder let filters: () -> Filters
    @ViewBuilder let actions: () -> Actions
    @ViewBuilder let content: () -> Content
    @Environment(\.umbra) private var theme

    var body: some View {
        let p = theme.palette
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                filters()
                Spacer(minLength: 8)
                HStack(spacing: 8) { actions() }
            }
            .padding(.horizontal, 14).padding(.vertical, 8)
            .frame(maxWidth: .infinity, alignment: .leading)
            Rectangle().fill(p.line).frame(height: 1)
            content()
        }
        .foregroundStyle(p.fg)
        .umbraSurface(.panel)
        .clipShape(RoundedRectangle(cornerRadius: Radius.md, style: .continuous))
    }
}

/// One filter of a `ListLayout` toolbar: its label, then the select.
struct ListFilter<Value: Hashable>: View {
    let label: String
    @Binding var selection: Value
    let options: [Option<Value>]
    @Environment(\.umbra) private var theme

    var body: some View {
        HStack(spacing: 6) {
            Text(label).font(Umbra.Font.sm).foregroundStyle(theme.palette.fg3).lineLimit(1)
            Select(label, selection: $selection, options: options).fixedSize()
        }
    }
}
