// TEMP umbra shim — target: Umbra/Atoms/Segmented
import SwiftUI

/// @ui StretchedSegmented — full-width section navigation.
/// @spec Equal shares for up to five options, otherwise a full-width Select.
/// @keywords tabs, segmented, section, select
struct StretchedSegmented<Value: Hashable>: View {
    @Binding var selection: Value
    let options: [Option<Value>]
    let marked: Value?
    @Environment(\.umbra) private var theme
    @State private var hovered: Value?

    var body: some View {
        if options.count > 5 {
            picker
        } else {
            ViewThatFits(in: .horizontal) {
                segments
                picker
            }
        }
    }

    private var picker: some View {
        Select("", selection: $selection, options: options, fullWidth: true, style: .menu)
    }

    private var segments: some View {
        let p = theme.palette
        return EqualSegments {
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
                        .font(.system(size: 12, weight: .medium))
                        .monospacedDigit()
                        .lineLimit(1)
                        .fixedSize()
                        .foregroundStyle(selected || hovered == option.value ? p.fg : p.fg2)
                        .opacity(option.disabled ? 0.45 : 1)
                        .padding(.horizontal, 14)
                        .frame(maxWidth: .infinity)
                        .frame(height: 28)
                        .contentShape(Rectangle())
                        .transaction { $0.animation = nil }
                }
                .buttonStyle(.plain)
                .onHover { inside in
                    if inside { hovered = option.value } else if hovered == option.value { hovered = nil }
                }
                .disabled(option.disabled)
                .accessibilityAddTraits(selected ? .isSelected : [])
            }
        }
        .background {
            GeometryReader { proxy in
                if let index = options.firstIndex(where: { $0.value == selection }) {
                    let width = proxy.size.width / CGFloat(options.count)
                    let thumb = RoundedRectangle(cornerRadius: 4, style: .continuous)
                    thumb.fill(p.segThumb)
                        .overlay(thumb.strokeBorder(p.segThumbRing, lineWidth: p.segThumbRingWidth))
                        .shadow(color: p.segThumbShadow, radius: 1, y: 1)
                        .frame(width: width)
                        .offset(x: CGFloat(index) * width)
                        .animation(Motion.ease, value: selection)
                }
            }
        }
        .padding(2)
        .background(p.segTrack, in: RoundedRectangle(cornerRadius: Radius.sm, style: .continuous))
    }
}

// ViewThatFits asks for the ideal width before proposing the available row width.
private struct EqualSegments: SwiftUI.Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: LayoutSubviews, cache: inout ()) -> CGSize {
        let sizes = subviews.map { $0.sizeThatFits(.unspecified) }
        let ideal = (sizes.map(\.width).max() ?? 0) * CGFloat(sizes.count)
        return CGSize(width: max(ideal, proposal.width ?? 0), height: sizes.map(\.height).max() ?? 0)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: LayoutSubviews, cache: inout ()) {
        guard !subviews.isEmpty else { return }
        let width = bounds.width / CGFloat(subviews.count)
        for (index, view) in subviews.enumerated() {
            view.place(at: CGPoint(x: bounds.minX + CGFloat(index) * width, y: bounds.minY),
                       proposal: ProposedViewSize(width: width, height: bounds.height))
        }
    }
}
