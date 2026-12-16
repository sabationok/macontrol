import SwiftUI

/// Group tabs: a segmented control up to five groups, a select above that. Empty groups are visible and disabled.
struct GroupPicker: View {
    let groups: [ItemGroups.Group]
    let label: String
    @Binding var selection: String

    var body: some View {
        let options = groups.map { Option($0.value, $0.label, disabled: $0.disabled) }
        ChoiceSwitch(label: label, selection: $selection, options: options)
    }
}
