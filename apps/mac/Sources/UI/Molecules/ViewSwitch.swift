// TEMP Umbra shim — target: Umbra ViewSwitch, upstream in the next lib batch
import SwiftUI

/// @ui ViewSwitch — a mode switch and the content of the active option under it, no fill of its own.
/// @spec Segmented control up to five options, a Select above that. `panel`: the switch takes the full width with 12 pt padding,
/// each content child follows after a hairline. `page`: the switch fits its labels and sits centred, 18 pt gap, content leading-aligned.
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
            Divided {
                StretchedSegmented(selection: $selection, options: options, marked: marked)
                    .frame(maxWidth: .infinity)
                    .padding(12)
                content()
            }
        }
    }
}
