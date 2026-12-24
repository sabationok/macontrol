import SwiftUI

/// A row's link icon: `href` opens in the browser (the server gets nothing).
struct ItemToolButton: View {
    let tool: UiItemTool

    var body: some View {
        if let link = tool.link {
            IconButton("arrow.up.right.square", label: tool.label) { NSWorkspace.shared.open(link) }
        }
    }
}
