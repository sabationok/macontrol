import SwiftUI

/* ---------- notice / qr ---------- */

/// `.u-notice`: icon in the variant's tone, title over the text, a close button when the server allows it.
/// Whether it shows is the state's call (`show`, `once`; `renderNodes`). × only with `dismiss`: a click hides the
/// notice at once (pending) and sends the action; then the state decides (a closed one-time notice lands in
/// `notices.dismissed`). `send` reports no result here, so a failed action shows as the server's error toast and the
/// notice comes back when the page is opened again.
struct NoticeNode: View {
    let node: UiNotice
    let send: SendEvent
    @State private var pending = false

    var body: some View {
        if !pending {
            Notice(tone: node.variant.tone, symbol: node.icon?.symbol ?? symbol,
                        title: node.title ?? node.text, text: node.title == nil ? nil : node.text) {
                if let dismiss = node.dismiss {
                    IconButton("xmark", label: "Закрити") {
                        pending = true
                        send(.action(dismiss))
                    }
                }
            }
        }
    }

    private var symbol: String {
        switch node.variant {
        case .info: "info.circle"
        case .warn: "exclamationmark.triangle"
        case .error: "xmark.circle"
        }
    }
}
