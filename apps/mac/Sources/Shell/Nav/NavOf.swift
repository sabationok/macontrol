import Foundation

/// Port of `web/src/shell/nav/nav-of.ts` (`navOf`, the part that builds crumbs and tabs; the menu stays
/// `sidebarSections`). Same rule on both clients, from the page hierarchy only:
/// - tab owner `T` = the open page if it has children, else its parent;
/// - crumbs = the path from the top menu item to `T`, the last one opens `T`;
/// - tabs = the children of `T` only; the child on the path is selected, none on `T`'s own page;
/// - a detail page gets the path to itself and no tabs.
struct Nav: Equatable {
    var crumbs: [UiPageInfo] = []
    var tabs: [UiPageInfo] = []
    var selectedTab: String?
}

private func inNav(_ p: UiPageInfo) -> Bool { p.window == nil }
private func inMenu(_ p: UiPageInfo) -> Bool { inNav(p) && p.detail != true }
private func groupsModule(_ p: UiPageInfo) -> Bool { p.group == .modules || p.group == .debug }

/// The hierarchy from `parent` only. A module page without `parent` that is not first in its module hangs on the
/// first page of the module (Awake → its pages); nested modules carry `parent` explicitly.
private func parentsOf(_ pages: [UiPageInfo]) -> [String: UiPageInfo] {
    let byId = Dictionary(pages.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
    var firstOf: [String: UiPageInfo] = [:]
    for page in pages where inMenu(page) && groupsModule(page) {
        if let parent = page.parent, byId[parent] != nil { continue }
        let key = "\(page.group.rawValue)/\(page.module)"
        if firstOf[key] == nil { firstOf[key] = page }
    }
    var result: [String: UiPageInfo] = [:]
    for page in pages {
        let explicit = page.parent.flatMap { $0 != page.id ? byId[$0] : nil }
        let first = (inMenu(page) && groupsModule(page)) ? firstOf["\(page.group.rawValue)/\(page.module)"] : nil
        if let parent = explicit ?? (first.flatMap { $0.id != page.id ? $0 : nil }) { result[page.id] = parent }
    }
    return result
}

/// From the page up by `parent`, root first; a cycle stops at the repeat.
private func chainOf(_ page: UiPageInfo, _ parents: [String: UiPageInfo]) -> [UiPageInfo] {
    var chain: [UiPageInfo] = []
    var seen = Set<String>()
    var at: UiPageInfo? = page
    while let p = at, !seen.contains(p.id) {
        seen.insert(p.id)
        chain.insert(p, at: 0)
        at = parents[p.id]
    }
    return chain
}

/// Children of a page in index order; the page's own module pages go before nested modules.
private func childrenOf(_ page: UiPageInfo, _ pages: [UiPageInfo], _ parents: [String: UiPageInfo], _ modules: [UiModuleInfo]) -> [UiPageInfo] {
    let order = Dictionary(modules.enumerated().map { ($1.id, $0) }, uniquingKeysWith: { a, _ in a })
    func rank(_ p: UiPageInfo) -> Int { p.module == page.module ? -1 : (order[p.module] ?? modules.count) }
    return pages.enumerated()
        .filter { inMenu($0.element) && parents[$0.element.id]?.id == page.id }
        .sorted { rank($0.element) != rank($1.element) ? rank($0.element) < rank($1.element) : $0.offset < $1.offset }
        .map(\.element)
}

func navOf(_ pages: [UiPageInfo], _ modules: [UiModuleInfo], _ currentId: String?) -> Nav {
    guard let current = pages.first(where: { $0.id == currentId && inNav($0) }) else { return Nav() }
    let parents = parentsOf(pages)
    if current.detail == true { return Nav(crumbs: chainOf(current, parents)) }
    let own = childrenOf(current, pages, parents, modules)
    let owner = own.isEmpty ? (parents[current.id] ?? current) : current
    let isOwn = owner.id == current.id
    let tabs = isOwn ? own : childrenOf(owner, pages, parents, modules)
    return Nav(crumbs: chainOf(owner, parents), tabs: tabs, selectedTab: isOwn ? nil : current.id)
}

#if DEBUG
/// Debug assert table: the same cases as `apps/web/test/nav-of.test.ts` (the Mac has no test target).
/// Called once at launch in debug builds.
func navOfSelfCheck() {
    func page(_ id: String, _ module: String, parent: String? = nil, detail: Bool? = nil) -> UiPageInfo {
        UiPageInfo(id: id, module: module, title: id, icon: UiIcon(symbol: "circle", tone: .gray), group: .modules, parent: parent, detail: detail)
    }
    let pages = [page("a", "m"), page("a.x", "m"), page("a.y", "m"), page("d", "m", parent: "a.x", detail: true), page("solo", "s")]
    func ids(_ ps: [UiPageInfo]) -> [String] { ps.map(\.id) }
    let own = navOf(pages, [], "a")
    assert(ids(own.crumbs) == ["a"] && ids(own.tabs) == ["a.x", "a.y"] && own.selectedTab == nil, "owner page")
    let tab = navOf(pages, [], "a.y")
    assert(ids(tab.crumbs) == ["a"] && ids(tab.tabs) == ["a.x", "a.y"] && tab.selectedTab == "a.y", "child page")
    let det = navOf(pages, [], "d")
    assert(ids(det.crumbs) == ["a", "a.x", "d"] && det.tabs.isEmpty, "detail page")
    let solo = navOf(pages, [], "solo")
    assert(ids(solo.crumbs) == ["solo"] && solo.tabs.isEmpty && solo.selectedTab == nil, "leaf top item")
}
#endif
