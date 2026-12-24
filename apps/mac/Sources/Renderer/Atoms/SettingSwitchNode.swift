import SwiftUI

/// `SettingSwitchNode`: a `switch` node is a row with a switch control bound to the setting.
struct SettingSwitchNode: View {
    let id: String, label: String, hint: String?, icon: UiIcon?, setting: UiSettingRef, value: Bool, disabled: Bool
    let send: SendEvent

    var body: some View {
        RowNode(node: UiRow(id: id, label: label, hint: hint, icon: icon,
                            control: .toggle(value: value, disabled: disabled, setting: setting, on: nil, off: nil)),
                send: send)
    }
}
