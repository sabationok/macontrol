// TEMP umbra shim — target: Umbra/Molecules/ChoiceSwitch
import SwiftUI

/// @ui ChoiceSwitch — a segmented switch or a dropdown, based on the number of options.
/// @spec Takes a selection binding and options. Shows up to five segments and preserves disabled options.
/// @keywords segmented, select, dropdown, перемикач, вибір
struct ChoiceSwitch<Value: Hashable>: View {
    static var maxSegments: Int { 5 }

    let label: String
    @Binding var selection: Value
    let options: [Option<Value>]
    var marked: Value? = nil

    var body: some View {
        Group {
            if options.count <= Self.maxSegments {
                ViewThatFits(in: .horizontal) {
                    segmented.fixedSize()
                    Select(label, selection: $selection, options: options, fullWidth: true, style: .menu)
                }
            } else {
                ViewThatFits(in: .horizontal) {
                    Select(label, selection: $selection, options: options, style: .menu)
                    Select(label, selection: $selection, options: options, fullWidth: true, style: .menu)
                }
            }
        }
        .frame(minWidth: 0, maxWidth: .infinity, alignment: .center)
        .clipped()
    }

    private var segmented: some View {
        Segmented(selection: $selection, options: options, marked: marked)
    }
}
