import SwiftUI

/// One slice of a `Donut`: its share (`value`, in the same unit as the others), the text for the legend and a tone.
/// `opens` makes the legend row a button that reports the slice id.
public struct DonutSlice: Identifiable, Hashable {
    public var id: String
    public var label: String
    public var value: Double
    public var valueLabel: String
    public var tone: Tone
    public var hint: String?
    public var opens: Bool

    public init(id: String, label: String, value: Double, valueLabel: String, tone: Tone = .gray,
                hint: String? = nil, opens: Bool = false) {
        self.id = id
        self.label = label
        self.value = value
        self.valueLabel = valueLabel
        self.tone = tone
        self.hint = hint
        self.opens = opens
    }
}

/// @ui Donut — ring of slices with a centre text and a legend.
/// @spec slices: [DonutSlice]; `total` larger than the sum adds a grey remainder row (`restLabel`, `restValueLabel`);
///       `center` bold and `caption` small in the hole; a slice with `opens` is a legend button (`onOpen(id)`).
///       Static: no animation, no hover dimming. Side by side when wide, stacked when narrow. The host formats every text.
/// @keywords donut, ring, pie, share, legend, кільцева діаграма, частки
public struct Donut: View {
    private let slices: [DonutSlice]
    private let total: Double?
    private let center: String?
    private let caption: String?
    private let restLabel: String?
    private let restValueLabel: String?
    private let onOpen: ((String) -> Void)?
    @Environment(\.umbra) private var theme

    /// Ring thickness as a share of its size, and the gap between slices as a share of the circle (the web ring).
    private static let thickness: CGFloat = 0.12
    private static let gap: Double = 0.006

    public init(slices: [DonutSlice], total: Double? = nil, center: String? = nil, caption: String? = nil,
                restLabel: String? = nil, restValueLabel: String? = nil, onOpen: ((String) -> Void)? = nil) {
        self.slices = slices
        self.total = total
        self.center = center
        self.caption = caption
        self.restLabel = restLabel
        self.restValueLabel = restValueLabel
        self.onOpen = onOpen
    }

    private var sum: Double { slices.reduce(0) { $0 + max($1.value, 0) } }
    private var whole: Double { max(total ?? sum, sum, 1) }
    private var showsRest: Bool { (total ?? 0) > sum && restLabel != nil }

    public var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(alignment: .center, spacing: 18) {
                ring.frame(width: 170, height: 170)
                legend.frame(minWidth: 200)
            }
            VStack(alignment: .center, spacing: 14) {
                ring.frame(width: 170, height: 170)
                legend
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 16)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var ring: some View {
        let p = theme.palette
        // Each arc starts where the previous one ended; the gap is taken off the end of the arc.
        var start = 0.0
        let arcs: [(id: String, from: Double, to: Double, tone: Tone)] = slices.map { slice in
            let share = max(slice.value, 0) / whole
            defer { start += share }
            return (slice.id, start, max(start, start + share - Donut.gap), slice.tone)
        }
        return ZStack {
            GeometryReader { geo in
                let size = min(geo.size.width, geo.size.height)
                let line = size * Donut.thickness
                ZStack {
                    Circle().stroke(p.lineStrong, lineWidth: line)
                    ForEach(arcs, id: \.id) { arc in
                        Circle()
                            .trim(from: arc.from, to: arc.to)
                            .stroke(arc.tone.color(p), style: StrokeStyle(lineWidth: line, lineCap: .butt))
                    }
                }
                .padding(line / 2)
                .rotationEffect(.degrees(-90))
                .frame(width: size, height: size)
            }
            VStack(spacing: 2) {
                if let center {
                    Text(center).font(.system(size: 22, weight: .semibold)).tracking(-0.2).foregroundStyle(p.fg)
                }
                if let caption { Text(caption).font(Font.xs).foregroundStyle(p.fg3) }
            }
            .allowsHitTesting(false)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([center, caption].compactMap { $0 }.joined(separator: ", "))
    }

    private var legend: some View {
        VStack(spacing: 0) {
            ForEach(slices) { slice in
                if slice.opens, let onOpen {
                    DonutRowButton(action: { onOpen(slice.id) }) { legendRow(slice) }
                } else {
                    legendRow(slice)
                }
            }
            if showsRest, let restLabel {
                legendRow(label: restLabel, hint: nil, value: restValueLabel ?? "", tone: nil, chevron: false)
            }
        }
    }

    private func legendRow(_ slice: DonutSlice) -> some View {
        legendRow(label: slice.label, hint: slice.hint, value: slice.valueLabel, tone: slice.tone,
                  chevron: slice.opens && onOpen != nil)
    }

    private func legendRow(label: String, hint: String?, value: String, tone: Tone?, chevron: Bool) -> some View {
        let p = theme.palette
        return HStack(spacing: 10) {
            Circle().fill(tone?.color(p) ?? p.lineStrong).frame(width: 8, height: 8)
            (Text(label) + (hint.map { Text(" · \($0)").font(Font.xs).foregroundColor(p.fg3) } ?? Text("")))
                .font(.system(size: 12))
                .foregroundStyle(tone == nil ? p.fg3 : p.fg)
                .lineLimit(1)
                .truncationMode(.tail)
                .frame(maxWidth: .infinity, alignment: .leading)
            Text(value)
                .font(.system(size: 12).monospacedDigit())
                .foregroundStyle(tone == nil ? p.fg3 : p.fg2)
            if chevron {
                Image(systemName: "chevron.right")
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundStyle(p.fg3)
            }
        }
        .padding(.horizontal, 8)
        .frame(minHeight: 34)
        .contentShape(Rectangle())
    }
}

/// Legend row that opens something: a surface tint on hover, like the web row.
private struct DonutRowButton<Label: View>: View {
    let action: () -> Void
    @ViewBuilder let label: Label
    @State private var hovering = false
    @Environment(\.umbra) private var theme

    var body: some View {
        Button(action: action) { label }
            .buttonStyle(.plain)
            .background(hovering ? theme.palette.surface2 : .clear, in: RoundedRectangle(cornerRadius: Radius.sm))
            .onHover { hovering = $0 }
    }
}
