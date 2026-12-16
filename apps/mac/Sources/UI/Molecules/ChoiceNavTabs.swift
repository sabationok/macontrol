// TEMP umbra shim — target: Umbra/Molecules/NavTabs
import SwiftUI

/// @ui ChoiceNavTabs — page navigation that moves longer tab lists into a dropdown.
/// @spec Uses the supplied selection binding and options for both presentations.
/// @keywords navigation, tabs, dropdown, вкладки, сторінки
struct ChoiceNavTabs<Value: Hashable>: View {
    @Binding var selection: Value
    let options: [Option<Value>]

    var body: some View {
        if options.count > ChoiceSwitch<Value>.maxSegments {
            // More than five tabs: the same list as a dropdown, as on web (owner, 2026-12-16).
            Select("", selection: $selection, options: options, fullWidth: true, style: .menu)
                .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
        } else {
            // Never scrolls, never clips: the underlined row when it fits, else the dropdown.
            ViewThatFits(in: .horizontal) {
                NavTabs(selection: $selection, options: options).fixedSize(horizontal: true, vertical: false)
                Select("", selection: $selection, options: options, fullWidth: true, style: .menu)
            }
            // Navigation tabs start at the left edge, in line with the crumbs (owner, 2026-12-16 17:10).
            .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
        }
    }
}
