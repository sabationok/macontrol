import SwiftUI

/// «Чекаю сторінку…» only when the page is really late. A page that is not cached arrives from the server in a few
/// tens of milliseconds; drawing the empty state for that moment made every such switch flash.
struct PageWaiting: View {
    let label: String
    @State private var late = false

    var body: some View {
        Group {
            if late { EmptyState(label, symbol: "hourglass") }
        }
        .task {
            try? await Task.sleep(for: .milliseconds(400))
            late = true
        }
    }
}
