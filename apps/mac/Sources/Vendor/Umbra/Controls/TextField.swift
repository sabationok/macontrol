import SwiftUI

/// Field (`.u-field` + `.u-input`): small label above, inset input, hint or error below. `unit` is drawn right of
/// the input (`.u-input-unit`).
public struct TextField: View {
    private let label: String
    @Binding private var text: String
    private let placeholder: String
    private let hint: String?
    private let error: String?
    private let secure: Bool
    private let unit: String?
    @FocusState private var focused: Bool
    @Environment(\.umbra) private var theme

    public init(_ label: String, text: Binding<String>, placeholder: String = "", hint: String? = nil,
                error: String? = nil, secure: Bool = false, unit: String? = nil) {
        self.label = label
        _text = text
        self.placeholder = placeholder
        self.hint = hint
        self.error = error
        self.secure = secure
        self.unit = unit
    }

    public var body: some View {
        let p = theme.palette
        let shape = RoundedRectangle(cornerRadius: Radius.sm, style: .continuous)
        let border = error != nil ? p.danger : focused ? p.accent : p.lineStrong
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(Font.xs).foregroundStyle(p.fg3)
            HStack(spacing: 8) {
                input(p, shape: shape, border: border)
                if let unit {
                    Text(unit).font(Font.xs).foregroundStyle(p.fg3).fixedSize()
                }
            }
            if let note = error ?? hint {
                Text(note).font(Font.xs).foregroundStyle(error != nil ? p.danger : p.fg3)
            }
        }
    }

    private func input(_ p: Palette, shape: RoundedRectangle, border: Color) -> some View {
        Group {
            if secure {
                SecureField(placeholder, text: $text)
            } else {
                SwiftUI.TextField(placeholder, text: $text)
            }
        }
        .textFieldStyle(.plain)
        .font(.system(size: 12))
        .focused($focused)
        .padding(.horizontal, 12)
        .frame(height: 36)
        .background(p.bgApp, in: shape)
        .overlay(shape.strokeBorder(border, lineWidth: 1))
        .background(shape.stroke(focused && error == nil ? p.accentSoft : .clear, lineWidth: 6))
    }
}
