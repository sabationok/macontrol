// TEMP Umbra shim — target: Umbra ViewSwitch, upstream in the next lib batch
import SwiftUI

/// @ui ViewSwitch — a mode switch and the content of the active option under it; nothing is drawn around the switch.
/// @spec Segmented control up to five options, a Select above that. `panel`: no card of its own; the tabs are rows of the section's `Panel` card: the switch (full width, row padding, track with the thumb) is the first row,
/// the active content's children follow as rows of the same card, each after a hairline. `page`: the switch fits its labels and sits centred, 18 pt gap, content leading-aligned.
/// @keywords tabs, view switch, segmented, select, перемикач
struct ViewSwitch<Value: Hashable, Content: View>: View {
    enum Layout { case panel, page }

    let layout: Layout
    @Binding var selection: Value
    let options: [Option<Value>]
    var marked: Value? = nil
    /// The content of the active option; in `panel` every child of it gets a hairline above.
    @ViewBuilder let content: () -> Content

    var body: some View {
        switch layout {
        case .page:
            VStack(alignment: .leading, spacing: 18) {
                ChoiceSwitch(selection: $selection, options: options, marked: marked)
                    .frame(maxWidth: .infinity)
                content()
            }
        case .panel:
            // No card of its own: a section's card holds it. The switch is the first row (row padding, hairline below), then the
            // active content's children as rows of the same card; `Divided` puts the hairlines between them.
            Divided {
                StretchedSegmented(selection: $selection, options: options, marked: marked)
                    .frame(maxWidth: .infinity)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                content()
            }
        }
    }
}
