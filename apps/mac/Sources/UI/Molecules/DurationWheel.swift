// TEMP umbra shim — target: Umbra/Molecules/DurationWheel
import SwiftUI

/// @ui DurationWheel — a modal with the drum wheels of hours and minutes.
/// @spec minutes in `min...max`, minutes wheel moves by `step`; only confirmation returns a value.
/// @keywords duration, wheel, modal, тривалість
struct DurationWheel: View {
    let title: String
    let confirmLabel: String
    let onConfirm: (Int) -> Void
    let onClose: () -> Void
    @Environment(\.umbra) private var theme
    @State private var entry: DurationWheelModel

    init(title: String, value: Int?, min: Int, max: Int, step: Int, confirmLabel: String = "Зберегти",
         onConfirm: @escaping (Int) -> Void, onClose: @escaping () -> Void) {
        self.title = title
        self.confirmLabel = confirmLabel
        self.onConfirm = onConfirm
        self.onClose = onClose
        _entry = State(initialValue: DurationWheelModel(value: value, min: min, max: max, step: step))
    }

    var body: some View {
        Modal(title, width: 320, cancel: "Скасувати", onClose: onClose) {
            EmptyView()
        } content: {
            VStack(spacing: 12) {
                Text(DurationWheelModel.label(entry.total))
                    .font(Umbra.Font.lg.weight(.semibold))
                    .monospacedDigit()
                    .foregroundStyle(theme.palette.fg)
                HStack(spacing: 4) {
                    TimeWheel(label: "Години", count: entry.hourCount, selected: entry.hour) { entry.pickHour($0) }
                    unit("год")
                    TimeWheel(label: "Хвилини", count: entry.minuteCount, step: entry.step, selected: entry.minute) {
                        entry.pickMinute($0)
                    }
                    unit("хв")
                }
                .frame(maxWidth: Umbra.Layout.rowMinHeight * 5)
            }
            .frame(maxWidth: .infinity)
        } actions: {
            Button(confirmLabel) {
                onConfirm(entry.total)
                onClose()
            }
            .buttonStyle(.umbra(.accent))
            .disabled(!entry.isValid)
        }
    }

    private func unit(_ text: String) -> some View {
        Text(text).font(Umbra.Font.sm).foregroundStyle(theme.palette.fg2)
    }
}
