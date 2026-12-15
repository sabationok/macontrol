// TODO(cleanup): local shim — give to swift-umbra-lib with the next batch
import SwiftUI

/// Search field (`.u-search`): a magnifier, the inset input without a label, a clear button while there is text.
/// Same height and border as `TextField`'s input.
public struct SearchField: View {
    @Binding private var text: String
    private let placeholder: String
    @FocusState private var focused: Bool
    @Environment(\.umbra) private var theme

    public init(text: Binding<String>, placeholder: String = "Пошук") {
        _text = text
        self.placeholder = placeholder
    }

    public var body: some View {
        let p = theme.palette
        let shape = RoundedRectangle(cornerRadius: Radius.sm, style: .continuous)
        HStack(spacing: 6) {
            Image(systemName: "magnifyingglass").font(.system(size: 11)).foregroundStyle(p.fg3)
            SwiftUI.TextField(placeholder, text: $text)
                .textFieldStyle(.plain)
                .font(.system(size: 12))
                .focused($focused)
            if !text.isEmpty {
                Button { text = "" } label: {
                    Image(systemName: "xmark.circle.fill").font(.system(size: 11)).foregroundStyle(p.fg3)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Очистити")
            }
        }
        .padding(.horizontal, 10)
        .frame(height: 30)
        .background(p.bgApp, in: shape)
        .overlay(shape.strokeBorder(focused ? p.accent : p.lineStrong, lineWidth: 1))
    }
}
