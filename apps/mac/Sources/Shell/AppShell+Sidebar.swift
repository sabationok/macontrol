import SwiftUI

extension AppShell {
    /// `.s-host`: app title, then «host · онлайн/офлайн»; the icon is accent while the Mac is online.
    var host: some View {
        let online = server.connected && server.macOnline
        return SidebarHost(server.shell?.app.title ?? "MaControl",
                                subtitle: "\(server.macHost) · \(online ? "онлайн" : "офлайн")",
                                online: online)
    }

    /// `.s-demo`: where the layout comes from and whether clicks reach the server. The build's name and version are in
    /// the dev indicator, not here.
    @ViewBuilder
    var source: some View {
        switch server.origin {
        case .socket where server.connected:
            SidebarSource("Сервер активний", detail: "Зміни видно одразу", symbol: "bolt.horizontal",
                               tone: .green)
        case .socket:
            SidebarSource("Сервер недоступний", detail: server.launchNote ?? "Пробую підключитися знову", symbol: "bolt.horizontal",
                               tone: .red)
        case .file:
            SidebarSource("Знімок з файлу", detail: "Кнопки нічого не роблять")
        }
    }

    /// `NavNode` / `SubNode`: a disabled module stays visible, greyed, with the reason as a hint; it does not expand.
    /// Children show only under the top item that holds the open page (`open`, the top crumb); the others are one line.
    func navGroups(_ sections: [SidebarSection], _ labelOf: (UiPageInfo) -> String, open: String?) -> [SidebarGroup] {
        let disabledOf = Dictionary((server.shell?.modules ?? []).compactMap { m in m.disabled.map { (m.id, $0) } },
                                    uniquingKeysWith: { a, _ in a })
        func item(_ node: SidebarNode, top: Bool) -> SidebarItem {
            let disabled = top ? disabledOf[node.page.module] : nil
            return SidebarItem(id: node.page.id, title: labelOf(node.page),
                                    symbol: top ? node.page.icon.symbol : nil,
                                    disabled: disabled != nil, hint: disabled,
                                    children: disabled == nil && (!top || node.page.id == open) ? node.children.map { item($0, top: false) } : [])
        }
        return sections.map { section in
            SidebarGroup(id: section.key, title: section.key == "system" ? "Система" : nil,
                              items: section.nodes.map { item($0, top: true) })
        }
    }
}
