import SwiftUI

/// Toned square with an SF Symbol (`.u-row-icon`).
public struct RowIcon: View {
    private let symbol: String
    private let tone: Tone?
    private let size: CGFloat
    @Environment(\.umbra) private var theme

    public init(_ symbol: String, tone: Tone? = nil, size: CGFloat = 26) {
        self.symbol = symbol
        self.tone = tone
        self.size = size
    }

    public var body: some View {
        let p = theme.palette
        let color = tone?.color(p) ?? p.fg2
        let base = tone?.color(p) ?? p.fg3
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.27, style: .continuous).fill(base.opacity(0.14))
            Image(systemName: Symbol.outline(symbol))
                .font(.system(size: (size * 0.52).rounded(), weight: .medium))
                .foregroundStyle(color)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// Row (`.u-row`): icon, label with hint, value and/or a trailing control. `prominent` is the large first row
/// of a module page. `error` replaces the hint and is drawn in danger. `reserveHint` keeps the height of a label with
/// a hint line even when there is none (a setting row whose caption comes and goes), the text centred in it.
public struct Row<Control: View>: View {
    private let label: String
    private let hint: String?
    private let error: String?
    private let value: String?
    private let symbol: String?
    private let tone: Tone?
    private let prominent: Bool
    private let reserveHint: Bool
    private let control: Control
    @Environment(\.umbra) private var theme

    public init(_ label: String, hint: String? = nil, error: String? = nil, value: String? = nil,
                symbol: String? = nil, tone: Tone? = nil, prominent: Bool = false, reserveHint: Bool = false,
                @ViewBuilder control: () -> Control) {
        self.label = label
        self.hint = hint
        self.error = error
        self.value = value
        self.symbol = symbol
        self.tone = tone
        self.prominent = prominent
        self.reserveHint = reserveHint
        self.control = control()
    }

    public var body: some View {
        let p = theme.palette
        HStack(spacing: 12) {
            if let symbol {
                RowIcon(symbol, tone: tone, size: prominent ? 38 : 26)
            }
            ZStack(alignment: .leading) {
                if reserveHint {
                    // As tall as one label line plus one hint line: the real text is centred in it.
                    VStack(alignment: .leading, spacing: 3) {
                        Text(" ").font(.system(size: prominent ? 15 : 12))
                        Text(" ").font(Font.xs)
                    }
                    .hidden()
                    .accessibilityHidden(true)
                }
                VStack(alignment: .leading, spacing: 3) {
                    Text(label)
                        .font(.system(size: prominent ? 15 : 12, weight: prominent ? .semibold : .regular))
                        .foregroundStyle(p.fg)
                    if let note = error ?? hint {
                        Text(note).font(Font.xs).foregroundStyle(error != nil ? p.danger : p.fg3).lineSpacing(2)
                    }
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            if let value {
                Text(value)
                    .font(.system(size: 12).monospacedDigit())
                    .foregroundStyle(p.fg2)
                    .multilineTextAlignment(.trailing)
            }
            control
        }
        .padding(.horizontal, 14)
        .padding(.vertical, prominent ? 14 : 8)
        .frame(minHeight: Layout.rowMinHeight)
    }
}

public extension Row where Control == EmptyView {
    init(_ label: String, hint: String? = nil, error: String? = nil, value: String? = nil, symbol: String? = nil,
         tone: Tone? = nil, prominent: Bool = false) {
        self.init(label, hint: hint, error: error, value: value, symbol: symbol, tone: tone,
                  prominent: prominent) { EmptyView() }
    }
}

/// Row with a switch on the right: the most common settings row.
public struct SwitchRow: View {
    private let label: String
    private let hint: String?
    private let symbol: String?
    private let tone: Tone?
    @Binding private var isOn: Bool

    public init(_ label: String, hint: String? = nil, symbol: String? = nil, tone: Tone? = nil,
                isOn: Binding<Bool>) {
        self.label = label
        self.hint = hint
        self.symbol = symbol
        self.tone = tone
        _isOn = isOn
    }

    public var body: some View {
        Row(label, hint: hint, symbol: symbol, tone: tone) {
            Toggle(label, isOn: $isOn).toggleStyle(.umbra).labelsHidden()
        }
    }
}

/// List row (`.u-list-row`): optional dot, title, subtitle, trailing text; highlights on hover.
public struct ListRow<Trailing: View>: View {
    private let title: String
    private let subtitle: String?
    private let dot: Tone?
    /// 0…1: заливка рядка зліва направо кольором `dot` (частка від цілого), росте при появі.
    private let share: Double?
    private let trailing: Trailing
    @State private var hovering = false
    @State private var grown = false
    @Environment(\.umbra) private var theme

    // TODO(cleanup): share-заливка — локальний шим, віддати в swift-umbra-lib разом з наступним батчем.
    public init(_ title: String, subtitle: String? = nil, dot: Tone? = nil, share: Double? = nil,
                @ViewBuilder trailing: () -> Trailing) {
        self.title = title
        self.subtitle = subtitle
        self.dot = dot
        self.share = share
        self.trailing = trailing()
    }

    public var body: some View {
        let p = theme.palette
        HStack(spacing: 12) {
            if let dot { Dot(dot) }
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.system(size: 12))
                if let subtitle { Text(subtitle).font(Font.xs).foregroundStyle(p.fg3) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            trailing
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(alignment: .leading) {
            if let share {
                GeometryReader { geo in
                    (dot ?? .gray).color(p).opacity(0.14)
                        .frame(width: geo.size.width * min(1, max(0.01, grown ? share : 0)))
                }
            }
        }
        .background(hovering ? p.surface2.opacity(0.6) : .clear)
        .onHover { hovering = $0 }
        .onAppear { withAnimation(.easeOut(duration: 0.6)) { grown = true } }
        .animation(.easeOut(duration: 0.45), value: share)
    }
}

public extension ListRow where Trailing == Text {
    init(_ title: String, subtitle: String? = nil, dot: Tone? = nil, share: Double? = nil, trailing: String) {
        self.init(title, subtitle: subtitle, dot: dot, share: share) {
            Text(trailing).font(.system(size: 11).monospacedDigit()).foregroundStyle(.secondary)
        }
    }
}
