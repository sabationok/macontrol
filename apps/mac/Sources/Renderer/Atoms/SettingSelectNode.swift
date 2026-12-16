import SwiftUI

/// `SettingSelectNode`: a `select` node is a row with a select control bound to the setting.
struct SettingSelectNode: View {
    let id: String, label: String, hint: String?, icon: UiIcon?, setting: UiSettingRef, value: String
    let options: [UiOption], custom: UiCustomNumber?, disabled: Bool
    let send: SendEvent

    var body: some View {
        RowNode(node: UiRow(id: id, label: label, hint: hint, icon: icon,
                            control: .select(value: value, options: options, custom: custom, disabled: disabled, setting: setting,
                                             action: nil, menu: false)),
                send: send)
    }
}
