// TEMP umbra shim — target: Umbra/Molecules/ChoiceChips
import SwiftUI

/// @ui ChoiceChips — independent small buttons, as in web ChoiceControl.
/// @spec options, label and click callback. The parent disables the group.
/// @keywords choice, chips, дії
struct ChoiceChips<Item: Identifiable>: View {
    let options: [Item]
    let label: KeyPath<Item, String>
    let onPick: (Item) -> Void

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 6) { chips }.fixedSize()
            VStack(alignment: .trailing, spacing: 6) { chips }
        }
        .buttonStyle(.umbra(size: .small))
    }

    private var chips: some View {
        ForEach(options) { item in
            Button(item[keyPath: label]) { onPick(item) }
        }
    }
}
