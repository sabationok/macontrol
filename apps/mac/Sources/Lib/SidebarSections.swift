import Foundation

/// 1:1 port of `web/src/lib/sidebar-sections.ts`: same types, same function names, same rules, so both
/// clients build the same menu from the same route index.

/// A menu node: a page and its child nodes (Awake → Налаштування сесії, Трекінг…). Recursive: a nested module
/// (Групи under Telegram) is a child node with its own pages.
struct SidebarNode: Hashable {
    var page: UiPageInfo
    var children: [SidebarNode]
}

/// A group of menu items, set apart from the others.
struct SidebarSection: Hashable {
    var key: String
    var nodes: [SidebarNode]
}

/// A module is its first page, the module's other pages are its children; system pages follow as their own
/// group, then the Debug pages. Empty groups are dropped. Module order comes from `shell.modules`.
func sidebarSections(_ shell: UiShell?) -> [SidebarSection] {
    // Сторінки окремих вікон (`window`) у меню не йдуть: їх відкриває кнопка вікна.
    let pages = (shell?.pages ?? []).filter { $0.window == nil }
    let modules = shell?.modules ?? []
    // Detail pages (an app in «Памʼять») have no menu item and no tab: the parent page's cards lead to them.
    func pagesOf(_ id: String, _ group: UiPageInfo.Group = .modules) -> [UiPageInfo] {
        pages.filter { $0.module == id && $0.group == group && $0.detail != true }
    }
    // A module with `parent` (Групи → Telegram) has no item of its own: its pages are the provider's children,
    // after the provider's own pages.
    func moduleNode(_ id: String) -> [SidebarNode] {
        let own = pagesOf(id)
        guard let page = own.first else { return [] }
        let nested = modules.filter { $0.parent == id && $0.disabled == nil }.flatMap { moduleNode($0.id) }
        return [SidebarNode(page: page, children: own.dropFirst().map { SidebarNode(page: $0, children: []) } + nested)]
    }
    let nodes = modules.filter { $0.parent == nil }.flatMap { moduleNode($0.id) }
    // A system page with `parent` is its parent's child, like a module's pages: «Налаштування» → «Вигляд».
    let systemPages = pages.filter { $0.group == .system && $0.detail != true }
    let system = systemPages.filter { $0.parent == nil }.map { page in
        SidebarNode(page: page, children: systemPages.filter { $0.parent == page.id }.map { SidebarNode(page: $0, children: []) })
    }
    // Debug pages of every module (the server's Debug module): first page is the entry, the rest its children.
    let debug = modules.flatMap { module -> [SidebarNode] in
        let own = pagesOf(module.id, .debug)
        guard let page = own.first else { return [] }
        return [SidebarNode(page: page, children: own.dropFirst().map { SidebarNode(page: $0, children: []) })]
    }
    return [SidebarSection(key: "modules", nodes: nodes), SidebarSection(key: "system", nodes: system),
            SidebarSection(key: "debug", nodes: debug)]
        .filter { !$0.nodes.isEmpty }
}

/// Every menu page in order: parent, then its children (depth first).
func sidebarPages(_ sections: [SidebarSection]) -> [UiPageInfo] {
    func walk(_ node: SidebarNode) -> [UiPageInfo] { [node.page] + node.children.flatMap(walk) }
    return sections.flatMap { $0.nodes.flatMap(walk) }
}

/// `pathToPage`: the path of a page from the index. A detail page comes after its `parent`'s path and has no tabs;
/// the parent may be a detail page too (group → app → «Огляд»), then the path goes up through the index.
func pathToPage(_ sections: [SidebarSection], _ page: UiPageInfo?, _ pages: [UiPageInfo]) -> [SidebarNode] {
    guard let page, page.detail == true, let parentId = page.parent else { return pathTo(sections, page?.id) }
    let parentPage = pages.first { $0.id == parentId && $0.detail == true }
    let parent = if let parentPage, parentPage.id != page.id { pathToPage(sections, parentPage, pages) } else { pathTo(sections, parentId) }
    return parent.isEmpty ? [] : parent + [SidebarNode(page: page, children: [])]
}

/// Path from the root to page `id`: [module, …, the page]; empty when there is no such page.
func pathTo(_ sections: [SidebarSection], _ id: String?) -> [SidebarNode] {
    func find(_ node: SidebarNode) -> [SidebarNode]? {
        if node.page.id == id { return [node] }
        for child in node.children {
            if let rest = find(child) { return [node] + rest }
        }
        return nil
    }
    for node in sections.flatMap(\.nodes) {
        if let path = find(node) { return path }
    }
    return []
}

/// Tabs of the current level. A page with children is a level itself: it and its children. A leaf page belongs
/// to its parent's level. Without children on the level there are no tabs.
func levelOf(_ path: [SidebarNode]) -> (level: SidebarNode?, tabs: [UiPageInfo]) {
    let current = path.last
    let level: SidebarNode? = (current?.children.isEmpty == false) ? current : (path.count >= 2 ? path[path.count - 2] : nil)
    return (level, level.map { [$0.page] + $0.children.map(\.page) } ?? [])
}
