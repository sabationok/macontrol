import SwiftUI

/// `MenuOf`: the «⋯» menu (`DotMenu`).
struct MenuOf: View {
    let items: [UiMenuItem]
    let send: SendEvent
    @EnvironmentObject private var runner: RunAction

    var body: some View {
        MenuButton(items.map { item in
            MenuEntry(id: item.id, title: item.label, symbol: item.icon?.symbol, variant: item.variant.umbra,
                           hint: item.hint, disabled: item.disabled ?? false) { runner.run(fromMenuItem(item), send: send) }
        })
    }
}
