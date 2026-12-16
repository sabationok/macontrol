import SwiftUI

/// `SourceBanner`: only a page that did not parse. Whether the server answers is the sidebar's server line, not a
/// banner on every page.
struct SourceBanner: View {
    @ObservedObject var server: ServerConnection

    var body: some View {
        if server.connected, let problem = server.problem {
            Notice(tone: .yellow, symbol: "exclamationmark.triangle", title: "Сторінка не розібралась", text: problem)
        }
    }
}
