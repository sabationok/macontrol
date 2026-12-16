/// Port of `moduleLabels` in `web/src/shell/app-shell.tsx`: the name of a menu item, crumb and title. A page
/// that starts a module (top level, or a nested module like Групи under Telegram) is named by the module's title from
/// `shell.modules`, not by its own `title`, so the menu item does not change when the server renames the page
/// (Awake → «Сесія», «Огляд»). System pages and a module's subpages keep their own `title`. Tabs are not touched.
func moduleLabels(_ shell: UiShell?, _ sections: [SidebarSection]) -> (UiPageInfo) -> String {
    var parentModule: [String: String?] = [:]
    func walk(_ nodes: [SidebarNode], _ parent: UiPageInfo?) {
        for node in nodes {
            parentModule[node.page.id] = .some(parent?.module)
            walk(node.children, node.page)
        }
    }
    sections.forEach { walk($0.nodes, nil) }
    let titles = Dictionary((shell?.modules ?? []).map { ($0.id, $0.title) }, uniquingKeysWith: { a, _ in a })
    return { page in
        let startsModule = (page.group == .modules || page.group == .debug) && (parentModule[page.id] ?? nil) != page.module
        return (startsModule ? titles[page.module] : nil) ?? page.title
    }
}
