import SwiftUI

/// Group tabs: a segmented control up to five groups, a select above that. Empty groups are visible and disabled.
struct GroupPicker: View {
    let groups: [ItemGroups.Group]
    @Binding var selection: String

    var body: some View {
        let options = groups.map { Option($0.value, $0.label, disabled: $0.disabled) }
        ChoiceSwitch(selection: $selection, options: options)
    }
}
