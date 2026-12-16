// TEMP umbra shim — target: Umbra/Molecules/NavTabs
import SwiftUI

/// @ui ChoiceNavTabs — page navigation that moves longer tab lists into a dropdown.
/// @spec Uses the supplied selection binding and options for both presentations.
/// @keywords navigation, tabs, dropdown, вкладки, сторінки
struct ChoiceNavTabs<Value: Hashable>: View {
    let label: String
    @Binding var selection: Value
    let options: [Option<Value>]

    var body: some View {
        if options.count > ChoiceSwitch<Value>.maxSegments {
            ChoiceSwitch(label: label, selection: $selection, options: options)
        } else {
            // Never scrolls, never clips: the underlined row when it fits, else the dropdown.
            ViewThatFits(in: .horizontal) {
                NavTabs(selection: $selection, options: options).fixedSize(horizontal: true, vertical: false)
                Select(label, selection: $selection, options: options, fullWidth: true, style: .menu)
            }
            .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
        }
    }
}
