import SwiftUI

/// `SectionHint` (`.u-section-hint`): a quiet caption under a block, aligned with the section's own text — 4 pt in from
/// the edge, pulled 4 pt up towards the block above. Not a card paragraph like `Note` (14 / 12 padding).
/// TODO(swift-umbra-lib): local addition to the vendored copy; upstream it with the next sync.
public struct SectionHint: View {
    private let text: String
    @Environment(\.umbra) private var theme

    public init(_ text: String) {
        self.text = text
    }

    public var body: some View {
        Text(text)
            .font(Font.xs)
            .lineSpacing(2)
            .foregroundStyle(theme.palette.fg3)
            .frame(maxWidth: .infinity, alignment: .leading)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, 4)
            .padding(.top, -4)
    }
}
