// TEMP Umbra shim — target: Umbra ViewSwitch, upstream in the next lib batch
import SwiftUI

/// @ui ViewSwitch — a mode switch and the content of the active option under it; nothing is drawn around the switch.
/// @spec Segmented control up to five options, a Select above that. `panel`: the switch takes the full width on the page background (no background around it: only the selected segment's thumb),
/// 8 pt under it a `Panel` card holds the active content, each child after a hairline. `page`: the switch fits its labels and sits centred, 18 pt gap, content leading-aligned.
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
            // No background around the switch, only the selected segment: no card, frame, divider or padding around it. The card is only the content.
            VStack(alignment: .leading, spacing: 8) {
                StretchedSegmented(selection: $selection, options: options, marked: marked)
                    .frame(maxWidth: .infinity)
                Panel { content() }
            }
        }
    }
}
