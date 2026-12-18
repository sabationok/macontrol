import Charts
import SwiftUI

/// One bar (or a segment of a stacked bar): bucket start, value, series ("" for a single series). `mark` — a jump:
/// a single-series bar is drawn in `danger`.
public struct ChartPoint: Hashable {
    public var start: Date
    public var value: Double
    public var series: String
    public var mark: Bool

    public init(start: Date, value: Double, series: String = "", mark: Bool = false) {
        self.start = start
        self.value = value
        self.series = series
        self.mark = mark
    }
}

/// A metric of the chart over its period (`.u-chart-metrics`): a small label over a bold value, already formatted.
public struct ChartMetric: Hashable {
    public var label: String
    public var value: String
    public init(_ label: String, _ value: String) {
        self.label = label
        self.value = value
    }
}

/// An event of the period (`.u-chart-insights`): a toned dot, a bold title and the text.
public struct ChartInsight: Hashable, Identifiable {
    public var id: String
    public var title: String
    public var text: String?
    public var tone: Tone
    public init(id: String, title: String, text: String? = nil, tone: Tone = .red) {
        self.id = id
        self.title = title
        self.text = text
        self.tone = tone
    }
}

/// Bar chart over time (`.u-chart`): title with the hovered (or last) bucket and its total on the right, bars 120 pt
/// high with hairlines at 25 / 50 / 75 %, an optional dashed limit and dashed average, the first and last bucket under
/// the bars (the average's label between them), a legend for stacked series, metrics and insights under it.
/// With periods the head holds a segmented switch and the bucket line moves under the head; the host owns the
/// selection and passes the chosen period's points. The host formats bucket labels and values; the chart only draws.
public struct Chart: View {
    private let title: String
    private let points: [ChartPoint]
    private let tones: [String: Tone]
    private let tone: Tone
    private let limit: Double?
    private let average: (value: Double, label: String)?
    /// Series drawn below the zero line (mirror chart, TEMP shim for the lib batch); empty — the usual stacked chart.
    private let below: Set<String>
    private let metrics: [ChartMetric]
    private let insights: [ChartInsight]
    private let empty: String?
    private let periods: [Option<String>]
    private let period: Binding<String>?
    private let bucketLabel: (Date) -> String
    private let valueLabel: (Double) -> String
    @State private var hover: Int?
    @Environment(\.umbra) private var theme

    private static let fallback: [Tone] = [.accent, .indigo, .green, .yellow, .red]

    public init(_ title: String, points: [ChartPoint], tone: Tone = .accent, tones: [String: Tone] = [:],
                limit: Double? = nil, average: (value: Double, label: String)? = nil, below: Set<String> = [], metrics: [ChartMetric] = [],
                insights: [ChartInsight] = [], empty: String? = nil,
                periods: [Option<String>] = [], period: Binding<String>? = nil,
                bucketLabel: @escaping (Date) -> String,
                valueLabel: @escaping (Double) -> String) {
        self.title = title
        self.points = points
        self.tone = tone
        self.tones = tones
        self.limit = limit
        self.average = average
        self.below = below
        self.metrics = metrics
        self.insights = insights
        self.empty = empty
        self.periods = periods
        self.period = period
        self.bucketLabel = bucketLabel
        self.valueLabel = valueLabel
    }

    private var starts: [Date] { Array(Set(points.map(\.start))).sorted() }
    private var series: [String] {
        var seen: [String] = []
        for p in points where !seen.contains(p.series) { seen.append(p.series) }
        return seen
    }

    private func toneOf(_ s: String, in series: [String]) -> Tone {
        if let t = tones[s] { return t }
        guard !s.isEmpty, let i = series.firstIndex(of: s) else { return tone }
        return Self.fallback[i % Self.fallback.count]
    }

    private static func totals(_ points: [ChartPoint], _ index: [Date: Int], _ count: Int) -> [Double] {
        var sums = [Double](repeating: 0, count: count)
        for point in points { if let i = index[point.start] { sums[i] += point.value } }
        return sums
    }

    private var mirrored: Bool { !below.isEmpty }

    /// «Прийнято … · Віддано …»: the upper series first, then the lower ones, each with its value in the bucket.
    private func mirrorPick(_ start: Date, _ series: [String]) -> String {
        let ordered = series.filter { !below.contains($0) } + series.filter { below.contains($0) }
        return ordered.map { name in
            let sum = points.filter { $0.start == start && $0.series == name }.reduce(0) { $0 + $1.value }
            return "\(name) \(valueLabel(sum))"
        }.joined(separator: " · ")
    }

    /// Mirror scales: the upper half by the max of its stacks (and limit / average), the lower half by its own max.
    private var mirrorTops: (up: Double, down: Double) {
        var up: [Date: Double] = [:], down: [Date: Double] = [:]
        for point in points {
            if below.contains(point.series) { down[point.start, default: 0] += point.value } else { up[point.start, default: 0] += point.value }
        }
        return (max(1, limit ?? 0, average?.value ?? 0, up.values.max() ?? 0), max(1, down.values.max() ?? 0))
    }

    public var body: some View {
        let p = theme.palette
        let starts = starts
        let index = Dictionary(uniqueKeysWithValues: starts.enumerated().map { ($1, $0) })
        // One pass over the points (was a filter per bucket); series once, not per bar.
        let totals = Self.totals(points, index, starts.count)
        let marked = Set(points.filter(\.mark).compactMap { index[$0.start] })
        let top = mirrored ? mirrorTops.up * 1.04 : max(1, limit ?? 0, average?.value ?? 0, totals.max() ?? 0) * 1.04
        let shown = hover ?? (starts.isEmpty ? nil : starts.count - 1)
        let series = series
        let switchable = periods.count > 1 && period != nil
        let pick = shown.map { mirrored ? "\(bucketLabel(starts[$0])) · \(mirrorPick(starts[$0], series))" : "\(bucketLabel(starts[$0])) · \(valueLabel(totals[$0]))" }

        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: switchable ? .center : .firstTextBaseline, spacing: 10) {
                Text(title).font(.system(size: 13, weight: .semibold)).foregroundStyle(p.fg)
                Spacer(minLength: 0)
                if switchable, let period {
                    Segmented(selection: Binding(get: { period.wrappedValue }, set: { hover = nil; period.wrappedValue = $0 }),
                              options: periods, compact: true) // TEMP Umbra shim: xs period switch
                        .fixedSize()
                } else {
                    Text(pick ?? valueLabel(totals.reduce(0, +)))
                        .font(Font.xs.monospacedDigit())
                        .foregroundStyle(p.fg3)
                }
            }
            if switchable, let pick {
                Text(pick).font(Font.xs.monospacedDigit()).foregroundStyle(p.fg3)
            }
            if starts.isEmpty, let empty {
                EmptyState(empty, symbol: "tray")
            } else {
                bars(p, starts: starts, index: index, marked: marked, top: top, series: series)
                HStack {
                    Text(starts.first.map(bucketLabel) ?? "")
                    Spacer()
                    if let average { Text("┄ \(average.label)"); Spacer() }
                    Text(starts.last.map(bucketLabel) ?? "")
                }
                .font(.system(size: 10).monospacedDigit())
                .foregroundStyle(p.fg3)
            }
            if series.count > 1 {
                HStack(spacing: 12) {
                    ForEach(series, id: \.self) { s in
                        HStack(spacing: 6) {
                            Circle().fill(toneOf(s, in: series).color(p)).frame(width: 7, height: 7)
                            Text(s)
                        }
                    }
                }
                .font(Font.xs)
                .foregroundStyle(p.fg2)
            }
            if !metrics.isEmpty {
                HStack(alignment: .top, spacing: 18) {
                    ForEach(metrics, id: \.self) { m in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(m.label).font(Font.xs).foregroundStyle(p.fg3)
                            Text(m.value).font(.system(size: 13, weight: .semibold).monospacedDigit()).foregroundStyle(p.fg)
                        }
                    }
                    Spacer(minLength: 0)
                }
            }
            if !insights.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(insights) { insight in
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Circle().fill(insight.tone.color(p)).frame(width: 7, height: 7)
                            Text(insight.title).font(.system(size: 12, weight: .semibold)).foregroundStyle(p.fg)
                            if let text = insight.text { Text(text).font(.system(size: 12)).foregroundStyle(p.fg2) }
                        }
                    }
                }
            }
        }
        .padding(14)
    }

    private func bars(_ p: Palette, starts: [Date], index: [Date: Int], marked: Set<Int>, top: Double,
                      series: [String]) -> some View {
        // Mirror: one normalized axis -1.04…1.04, up values by the upper scale, down values (negative) by their own.
        let tops = mirrorTops
        let down = tops.down * 1.04
        let norm: (Double) -> Double = { $0 / top }
        return Charts.Chart {
            if mirrored {
                ForEach([0.25, 0.75], id: \.self) { f in
                    RuleMark(y: .value("grid", f)).lineStyle(StrokeStyle(lineWidth: 0.5)).foregroundStyle(p.line)
                    RuleMark(y: .value("grid", -f)).lineStyle(StrokeStyle(lineWidth: 0.5)).foregroundStyle(p.line)
                }
                RuleMark(y: .value("zero", 0)).lineStyle(StrokeStyle(lineWidth: 1)).foregroundStyle(p.line)
            } else {
                ForEach([0.25, 0.5, 0.75], id: \.self) { f in
                    RuleMark(y: .value("grid", top * f))
                        .lineStyle(StrokeStyle(lineWidth: 0.5))
                        .foregroundStyle(p.line)
                }
            }
            ForEach(points, id: \.self) { point in
                let i = index[point.start] ?? 0
                let fill = marked.contains(i) && series.count == 1 ? Tone.red : toneOf(point.series, in: series)
                let isDown = mirrored && below.contains(point.series)
                let y = !mirrored ? point.value : (isDown ? -point.value / down : point.value / top)
                BarMark(x: .value("bucket", String(i)), y: .value("value", y), width: .ratio(0.62))
                    .foregroundStyle(fill.color(p))
                    .cornerRadius(1.5)
                    .opacity(hover == nil || hover == i ? 1 : 0.45)
            }
            if let average {
                RuleMark(y: .value("average", mirrored ? norm(average.value) : average.value))
                    .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 3]))
                    .foregroundStyle(p.fg3)
            }
            if let limit {
                RuleMark(y: .value("limit", mirrored ? norm(limit) : limit))
                    .lineStyle(StrokeStyle(lineWidth: 1, dash: [3, 3]))
                    .foregroundStyle(p.danger)
            }
        }
        .chartXScale(domain: starts.indices.map(String.init))
        .chartYScale(domain: mirrored ? -1.04...1.04 : 0...top)
        .chartXAxis(.hidden)
        .chartYAxis(.hidden)
        .chartLegend(.hidden)
        .chartOverlay { proxy in
            Rectangle().fill(.clear).contentShape(Rectangle())
                .onContinuousHover { phase in
                    switch phase {
                    case .active(let at): hover = proxy.value(atX: at.x, as: String.self).flatMap(Int.init)
                    case .ended: hover = nil
                    }
                }
        }
        .frame(height: 120)
        .accessibilityLabel(title)
    }
}

/// `Chart`'s frame with `Skeleton` in place of the bars and the bucket labels: the title is real, the
/// height is the chart's, so the page does not jump when the chart replaces it.
public struct ChartSkeleton: View {
    private let title: String
    @Environment(\.umbra) private var theme

    public init(_ title: String) { self.title = title }

    public var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(title).font(.system(size: 13, weight: .semibold)).foregroundStyle(theme.palette.fg)
                Spacer(minLength: 0)
                Skeleton(height: 10, width: 72)
            }
            Skeleton(height: 120)
            HStack {
                Skeleton(height: 8, width: 36)
                Spacer()
                Skeleton(height: 8, width: 36)
            }
            .frame(height: 13)
        }
        .padding(14)
    }
}
