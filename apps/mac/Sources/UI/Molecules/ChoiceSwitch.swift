// TEMP umbra shim — target: Umbra/Molecules/ChoiceSwitch
import SwiftUI

/// @ui ChoiceSwitch — a segmented switch or a dropdown, based on the number of options.
/// @spec Takes a selection binding and options. Shows up to five segments and preserves disabled options.
/// @keywords segmented, select, dropdown, перемикач, вибір
struct ChoiceSwitch<Value: Hashable>: View {
    static var maxSegments: Int { 5 }

    /// `fill`: take the whole row (leading) in a column; false = natural size, for a toolbar or a row beside other controls.
    var fill = true
    @Binding var selection: Value
    let options: [Option<Value>]
    var marked: Value? = nil

    var body: some View {
        let content = Group {
            if options.count <= Self.maxSegments {
                ViewThatFits(in: .horizontal) {
                    segmented.fixedSize()
                    Select("", selection: $selection, options: options, fullWidth: fill, style: .menu)
                }
            } else {
                ViewThatFits(in: .horizontal) {
                    Select("", selection: $selection, options: options, style: .menu)
                    Select("", selection: $selection, options: options, fullWidth: true, style: .menu)
                }
            }
        }
        if fill { content.frame(minWidth: 0, maxWidth: .infinity, alignment: .leading) } else { content }
    }

    private var segmented: some View {
        Segmented(selection: $selection, options: options, marked: marked)
    }
}
