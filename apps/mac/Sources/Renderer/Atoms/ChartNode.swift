import SwiftUI

/// `ChartNode` → `Chart` (`.u-chart`): head with the hovered bucket, bars, axis, legend.
/// Equatable: a page pushed again with the same points skips the chart's body (`.equatable()` at the call site).
/// With `periods`: a segmented switch in the head; the chosen period (this client's state, `period` or the first at
/// start) gives the points, unit, average, metrics, insights and the empty text — every period already came.
struct ChartNode: View, Equatable {
    let node: UiChart
    @State private var periodId: String?

    static func == (a: ChartNode, b: ChartNode) -> Bool { a.node == b.node }

    var body: some View {
        let periods = node.periods ?? []
        let period = periods.first { $0.id == (periodId ?? node.period) } ?? periods.first
        let unit = period?.unit ?? node.unit
        Chart(node.title,
              points: (period?.points ?? node.points).map {
                  ChartPoint(start: $0.start, value: $0.value, series: $0.series ?? "", mark: $0.mark ?? false)
              },
              tone: node.tone?.umbra ?? .accent,
              tones: (node.tones ?? [:]).mapValues(\.umbra),
              limit: node.limit,
              average: (period?.average ?? (period == nil ? node.average : nil)).map { ($0.value, $0.label) },
              below: Set(node.mirror?.below ?? []),
              metrics: (period?.metrics ?? (period == nil ? node.metrics : nil) ?? []).map { ChartMetric($0.label, $0.value) },
              insights: (period?.insights ?? (period == nil ? node.insights : nil) ?? []).map {
                  ChartInsight(id: $0.id, title: $0.title, text: $0.text, tone: $0.tone?.umbra ?? .red)
              },
              empty: period?.empty,
              periods: periods.map { Option($0.id, $0.label) },
              period: periods.count > 1 ? Binding(get: { period?.id ?? "" }, set: { periodId = $0 }) : nil,
              bucketLabel: { formatBucket($0, unit) },
              valueLabel: { formatValue($0, node.format) })
    }
}
