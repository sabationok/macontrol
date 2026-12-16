// TEMP umbra shim — target: Umbra/Molecules/TimeField
import SwiftUI

/// @ui TimeField — wall time with two wheels, port of web ui-shim/TimeField.tsx.
/// @spec value is HH:MM. Only confirmation returns a new value.
/// @keywords time, wheel, час
struct TimeField: View {
    let value: String
    let title: String
    let confirmLabel: String?
    let onConfirm: (String) -> Void
    @Environment(\.umbra) private var theme
    @State private var open = false
    @State private var entry = TimeFieldModel()
    @FocusState private var focused: Bool

    var body: some View {
        Button {
            entry = TimeFieldModel(value) ?? TimeFieldModel()
            open = true
        } label: {
            HStack(spacing: 8) {
                Text(TimeFieldModel(value)?.value ?? "--:--").monospacedDigit()
                Image(systemName: "clock")
            }
        }
        .buttonStyle(.umbra(size: .small))
        .popover(isPresented: $open, arrowEdge: .bottom) {
            VStack(spacing: 12) {
                HStack(spacing: 8) {
                    Text(title).font(Umbra.Font.sm).foregroundStyle(theme.palette.fg2)
                    Spacer()
                    HStack(spacing: 0) {
                        segment(.hour, entry.hour)
                        Text(":")
                        segment(.minute, entry.minute)
                    }
                    .font(Umbra.Font.lg.weight(.semibold).monospacedDigit())
                    .foregroundStyle(theme.palette.fg)
                    .padding(2)
                    .background(theme.palette.bgApp, in: RoundedRectangle(cornerRadius: Radius.md))
                }
                HStack(spacing: 4) {
                    TimeWheel(label: "Години", count: 24, selected: entry.hour) { entry.pick(.hour, $0) }
                    Text(":")
                        .font(Umbra.Font.lg)
                        .scaleEffect(2)
                        .foregroundStyle(theme.palette.fg.opacity(0.45))
                        .accessibilityHidden(true)
                    TimeWheel(label: "Хвилини", count: 60, selected: entry.minute) { entry.pick(.minute, $0) }
                }
                .frame(maxWidth: Umbra.Layout.rowMinHeight * 4)
                HStack(spacing: 8) {
                    Text(entry.caption).font(Umbra.Font.xs).foregroundStyle(theme.palette.fg2)
                    Spacer(minLength: 0)
                    Button(confirmLabel ?? "Почати", action: confirm)
                        .buttonStyle(.umbra(.accent, size: .small))
                        .fixedSize()
                }
            }
            .padding(14)
            .frame(width: 248)
            .background(theme.palette.surface1)
            .focusable()
            .focusEffectDisabled()
            .focused($focused)
            .onAppear { focused = true }
            .onKeyPress(phases: [.down, .repeat], action: handle)
            .onExitCommand { open = false }
        }
    }

    private func segment(_ part: TimeFieldModel.Segment, _ number: Int) -> some View {
        Button(TimeFieldModel.two(number)) { entry.pick(part); focused = true }
            .buttonStyle(.plain)
            .focusable(false)
            .padding(.horizontal, 4)
            .padding(.vertical, 2)
            .foregroundStyle(entry.segment == part ? theme.palette.accent : theme.palette.fg)
            .background(entry.segment == part ? theme.palette.accentSoft : .clear,
                        in: RoundedRectangle(cornerRadius: Radius.sm))
    }

    private func confirm() {
        onConfirm(entry.value)
        open = false
    }

    private func handle(_ press: KeyPress) -> KeyPress.Result {
        guard press.modifiers.isDisjoint(with: [.command, .control, .option]) else { return .ignored }
        switch press.key {
        case .escape: open = false
        case .return: confirm()
        case .upArrow: entry.step(-1)
        case .downArrow: entry.step(1)
        case .leftArrow: entry.pick(.hour)
        case .rightArrow: entry.pick(.minute)
        case .tab:
            let back = press.modifiers.contains(.shift)
            guard entry.segment == (back ? .minute : .hour) else { return .ignored }
            entry.pick(back ? .hour : .minute)
        default:
            guard press.characters.count == 1, let digit = Int(press.characters) else { return .ignored }
            entry.typeDigit(digit)
        }
        return .handled
    }
}
