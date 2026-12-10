import SwiftUI

/// Compact input for a row's trailing control (`.u-row .u-input-control .u-input`): 140 × 32, optional unit on the
/// right. Commits on Return and on focus loss, cancels on Escape. `label` is for accessibility only (the row shows it);
/// `invalid` draws the danger border, the message goes to the row's `error`.
public struct InlineField: View {
    private let label: String
    @Binding private var text: String
    private let placeholder: String
    private let unit: String?
    private let invalid: Bool
    private let onCommit: () -> Void
    private let onCancel: () -> Void
    @FocusState private var focused: Bool
    /// Text last committed by Return while focused, so the following focus loss does not commit it twice.
    @State private var committedText: String?
    /// Escape dropped focus: that focus loss is not a commit.
    @State private var cancelled = false
    @Environment(\.umbra) private var theme

    public init(_ label: String, text: Binding<String>, placeholder: String = "", unit: String? = nil,
                invalid: Bool = false, onCommit: @escaping () -> Void, onCancel: @escaping () -> Void) {
        self.label = label
        _text = text
        self.placeholder = placeholder
        self.unit = unit
        self.invalid = invalid
        self.onCommit = onCommit
        self.onCancel = onCancel
    }

    public var body: some View {
        let p = theme.palette
        let shape = RoundedRectangle(cornerRadius: Radius.sm, style: .continuous)
        let border = invalid ? p.danger : focused ? p.accent : p.lineStrong
        HStack(spacing: 8) {
            SwiftUI.TextField(placeholder, text: $text)
                .textFieldStyle(.plain)
                .font(.system(size: 12))
                .focused($focused)
                .padding(.horizontal, 12)
                .frame(width: 140, height: 32)
                .background(p.bgApp, in: shape)
                .overlay(shape.strokeBorder(border, lineWidth: 1))
                .background(shape.stroke(focused && !invalid ? p.accentSoft : .clear, lineWidth: 6))
                .accessibilityLabel(label)
                .onSubmit {
                    committedText = text
                    onCommit()
                }
                .onExitCommand {
                    cancelled = true
                    onCancel()
                    focused = false
                }
                .onChange(of: focused) { wasFocused, isFocused in
                    if isFocused {
                        cancelled = false
                    } else if wasFocused {
                        if !cancelled && committedText != text { onCommit() }
                        cancelled = false
                    }
                    committedText = nil
                }
            if let unit {
                Text(unit).font(Font.xs).foregroundStyle(p.fg3).fixedSize()
            }
        }
    }
}
