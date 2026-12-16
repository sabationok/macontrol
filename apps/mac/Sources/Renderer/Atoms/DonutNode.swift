import SwiftUI

/// `DonutNode` → `Donut`. A slice with `open` is a legend button only when this client has that page (`sduiOpen.can`).
struct DonutNode: View {
    let node: UiDonut
    @Environment(\.sduiOpen) private var opener

    var body: some View {
        let slices = node.slices.map { slice in
            DonutSlice(id: slice.id, label: slice.label, value: slice.value, valueLabel: slice.valueLabel,
                       tone: slice.tone.umbra, hint: slice.hint, opens: slice.open.map(opener.can) ?? false)
        }
        Donut(slices: slices, total: node.total, center: node.center, caption: node.caption,
              restLabel: node.restLabel, restValueLabel: node.restValueLabel) { id in
            if let page = node.slices.first(where: { $0.id == id })?.open { opener.open(page) }
        }
    }
}
