import SwiftUI

/// An option of a segmented control or a select.
public struct Option<Value: Hashable>: Identifiable {
    public var value: Value
    public var label: String
    public var disabled: Bool
    public var id: Value { value }

    public init(_ value: Value, _ label: String, disabled: Bool = false) {
        self.value = value
        self.label = label
        self.disabled = disabled
    }
}

/// Segmented control (`.u-seg`): a borderless track (`segTrack`) with the selected segment as a thumb (`segThumb`,
/// shadow and ring from the palette). Inactive labels are `fg2`, `fg` on hover.
///
/// Only the thumb moves: it is one layer under the labels, placed at the selected segment's frame (anchor
/// preference) and animated alone. Labels have a fixed width and never take part in the animation, so switching
/// (a chart period, say) does not make the text jump.
public struct Segmented<Value: Hashable>: View {
    @Binding private var selection: Value
    private let options: [Option<Value>]
    /// The segment that matters (the current power source): a small dot after its label, the label stays plain.
    private let marked: Value?
    /// TEMP Umbra shim — target: Umbra Segmented `size: .xs` (owner 2026-12-18: a chart's period switch is small).
    /// TODO(cleanup): replace by the lib's `size` when it ships.
    private let compact: Bool
    @Environment(\.umbra) private var theme
    @State private var hovered: Value?

    public init(selection: Binding<Value>, options: [Option<Value>], marked: Value? = nil, compact: Bool = false) {
        self.compact = compact
        _selection = selection
        self.options = options
        self.marked = marked
    }

    public var body: some View {
        let p = theme.palette
        HStack(spacing: 0) {
            ForEach(options) { option in
                let selected = option.value == selection
                Button {
                    selection = option.value
                } label: {
                    HStack(spacing: 6) {
                        Text(option.label)
                        if option.value == marked {
                            Circle().fill(p.accent).frame(width: 5, height: 5).accessibilityHidden(true)
                        }
                    }
                        .font(.system(size: compact ? 10 : 12, weight: .medium))
                        .monospacedDigit()
                        .lineLimit(1)
                        .fixedSize()
                        .foregroundStyle(selected || hovered == option.value ? p.fg : p.fg2)
                        .opacity(option.disabled ? 0.45 : 1)
                        .padding(.horizontal, compact ? 7 : 14)
                        .frame(height: compact ? 18 : 28)
                        .contentShape(Rectangle())
                        .transaction { $0.animation = nil }
                }
                .buttonStyle(.plain)
                .anchorPreference(key: SegmentFrames<Value>.self, value: .bounds) { [option.value: $0] }
                .onHover { inside in
                    if inside { hovered = option.value } else if hovered == option.value { hovered = nil }
                }
                .disabled(option.disabled)
                .accessibilityAddTraits(selected ? .isSelected : [])
            }
        }
        .backgroundPreferenceValue(SegmentFrames<Value>.self) { frames in
            GeometryReader { proxy in
                if let anchor = frames[selection] {
                    let rect = proxy[anchor]
                    RoundedRectangle(cornerRadius: 4, style: .continuous)
                        .fill(p.segThumb)
                        .overlay(RoundedRectangle(cornerRadius: 4, style: .continuous)
                            .strokeBorder(p.segThumbRing, lineWidth: p.segThumbRingWidth))
                        .shadow(color: p.segThumbShadow, radius: 1, y: 1)
                        .frame(width: rect.width, height: rect.height)
                        .offset(x: rect.minX, y: rect.minY)
                        .animation(Motion.ease, value: selection)
                }
            }
        }
        .padding(2)
        .background(p.segTrack, in: RoundedRectangle(cornerRadius: Radius.sm, style: .continuous))
    }
}

/// Each segment's bounds by value, for the thumb.
private struct SegmentFrames<Value: Hashable>: PreferenceKey {
    static var defaultValue: [Value: Anchor<CGRect>] { [:] }
    static func reduce(value: inout [Value: Anchor<CGRect>], nextValue: () -> [Value: Anchor<CGRect>]) {
        value.merge(nextValue()) { $1 }
    }
}
