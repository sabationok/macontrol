import SwiftUI

/// `picker`: groups and options are this client's view state; the gear of an option runs its own action. `.id` resets
/// the view when the server changes the set of groups or options.
struct PickerNode: View {
    let node: UiPicker
    let send: SendEvent
    @EnvironmentObject private var runner: RunAction

    var body: some View {
        let key = node.groups.map { "\($0.value):\($0.options.map(\.value).joined(separator: ","))" }.joined(separator: "|")
        Picker(label: node.label, selected: node.selected, groups: node.groups, hint: node.hint, actions: node.actions ?? [:]) {
            runner.run(fromMenuItem($0), send: send)
        }
        .id(key)
    }
}
