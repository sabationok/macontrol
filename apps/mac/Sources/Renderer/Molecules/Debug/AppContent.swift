import Foundation

/// The whole content of the app for the Debug page «Сторінки»: the navigation (route index) and the pages with every
/// node. Two shapes over the same data, as on the web (`apps/web/src/sdui/app-content.ts`): the tree
/// (modules → pages → nodes → children) and the flat index (one row per id: kind, parentId, children, props).
/// A page this client does not hold has no nodes: its entry says `loaded: false`.
enum AppContent {
    /// `shell` is `{ modules, pages }` as the server sent it; `pages` are the raw pages by id (`{ id, root, nodes }`).
    static func tree(shell: JSONValue?, pages: [String: JSONValue]) -> JSONValue? {
        guard let modules = modules(of: shell) else { return nil }
        var tree: [String: JSONValue] = [:]
        for module in modules {
            var entries: [String: JSONValue] = [:]
            for info in module.pages {
                guard case .object(var entry) = info.value else { continue }
                if let page = pages[info.id] { entry["nodes"] = .array(rootNodes(page)) } else { entry["loaded"] = .bool(false) }
                entries[info.id] = .object(entry)
            }
            var item = module.info
            item["pages"] = .object(entries)
            tree[module.id] = .object(item)
        }
        return .object(tree)
    }

    static func index(shell: JSONValue?, pages: [String: JSONValue]) -> JSONValue? {
        guard let modules = modules(of: shell) else { return nil }
        var rows: [String: JSONValue] = [:]
        for module in modules {
            rows[module.id] = row("module", parent: nil, children: module.pages.map(\.id), props: .object(module.info))
            for info in module.pages {
                guard let page = pages[info.id], case .object(let body) = page, case .object(let nodes)? = body["nodes"] else {
                    rows[info.id] = row("page", parent: module.id, children: [], props: info.value, loaded: false)
                    continue
                }
                let root = string(body["root"])
                rows[info.id] = row("page", parent: module.id, children: strings(nodes[root ?? ""].flatMap(field("children"))), props: info.value)
                for (id, value) in nodes where id != root {
                    let parent = string(field("parentId")(value)) ?? info.id
                    rows[id] = row("node", parent: parent, children: strings(field("children")(value)), props: field("node")(value) ?? .null)
                }
            }
        }
        return .object(rows)
    }

    // MARK: - Pieces

    private struct Module { let id: String; let info: [String: JSONValue]; let pages: [(id: String, value: JSONValue)] }

    /// Modules in the index order; a page of a module the index does not list goes under its own module id.
    private static func modules(of shell: JSONValue?) -> [Module]? {
        guard case .object(let body)? = shell, case .array(let modules)? = body["modules"] else { return nil }
        var byModule: [String: [(id: String, value: JSONValue)]] = [:]
        var order: [String] = []
        if case .array(let pages)? = body["pages"] {
            for page in pages {
                guard let id = string(field("id")(page)), let module = string(field("module")(page)) else { continue }
                byModule[module, default: []].append((id, page))
            }
        }
        var out: [Module] = []
        for module in modules {
            guard case .object(let info) = module, let id = string(info["id"]) else { continue }
            order.append(id)
            out.append(Module(id: id, info: info, pages: byModule[id] ?? []))
        }
        for (id, pages) in byModule.sorted(by: { $0.key < $1.key }) where !order.contains(id) {
            out.append(Module(id: id, info: ["id": .string(id)], pages: pages))
        }
        return out
    }

    private static func rootNodes(_ page: JSONValue) -> [JSONValue] {
        guard case .object(let body) = page, case .object(let nodes)? = body["nodes"], let root = string(body["root"]) else { return [] }
        return strings(nodes[root].flatMap(field("children"))).compactMap { nested($0, nodes) }
    }

    private static func nested(_ id: String, _ nodes: [String: JSONValue]) -> JSONValue? {
        guard let row = nodes[id] else { return nil }
        var out: [String: JSONValue] = [:]
        if case .object(let props)? = field("node")(row) { out = props }
        out["id"] = .string(id)
        let children = strings(field("children")(row)).compactMap { nested($0, nodes) }
        if !children.isEmpty { out["children"] = .array(children) }
        return .object(out)
    }

    private static func row(_ kind: String, parent: String?, children: [String], props: JSONValue, loaded: Bool? = nil) -> JSONValue {
        var row: [String: JSONValue] = ["kind": .string(kind), "parentId": parent.map(JSONValue.string) ?? .null,
                                        "children": .array(children.map(JSONValue.string)), "props": props]
        if let loaded { row["loaded"] = .bool(loaded) }
        return .object(row)
    }

    private static func field(_ key: String) -> (JSONValue) -> JSONValue? {
        { if case .object(let map) = $0 { map[key] } else { nil } }
    }

    private static func string(_ value: JSONValue?) -> String? {
        if case .string(let s)? = value { s } else { nil }
    }

    private static func strings(_ value: JSONValue?) -> [String] {
        if case .array(let list)? = value { list.compactMap { string($0) } } else { [] }
    }
}
