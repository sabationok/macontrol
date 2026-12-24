import Foundation

extension UiPageLayout {
    /// Вузли рендерера для цієї сторінки: рядки складаються у вкладені вузли з `id` рядка, рядок `tab` стає
    /// вкладкою свого `tabs`. Рядок, якого немає в таблиці, пропускається. Не на головному потоці — дати й графіки
    /// розбираються тут.
    ///
    /// `state` — the app's AppState copy (`AppStateJSON`): a row whose `show` fails is not built, a section whose
    /// children are all hidden by `show` neither; `bind` puts state values into the props; a section's `locked` is
    /// dropped unless its `when` matches. nil — rows as they came, nothing locked.
    func renderNodes(state: JSONValue? = nil, data: [String: JSONValue] = [:]) throws -> [UiNode] {
        func shown(_ id: String) -> Bool {
            guard let row = nodes[id], case .object(let props) = row.node else { return true }
            return AppStateJSON.isShown(state, props["show"])
        }
        func build(_ id: String, filters: [String: JSONValue]) -> JSONValue? {
            guard let row = nodes[id], case .object(let raw) = row.node, case .string(let type)? = raw["type"],
                  AppStateJSON.isShown(state, raw["show"]) else { return nil }
            // A closed one-time notice (`once`) is not drawn, like a node whose `show` fails.
            if type == "notice", case .string(let once)? = raw["once"],
               AppStateJSON.read(state, "notices.dismissed.\(once)") == .bool(true) { return nil }
            let value = data.isEmpty ? nil : DataRequest(node: raw, filters: filters).flatMap { data[$0.key] }
            if value == .null { return nil }
            let childFilters = DataRequest.childFilters(of: raw, inheriting: filters)
            func buildChild(_ id: String) -> JSONValue? { build(id, filters: childFilters) }
            var props = AppStateJSON.resolve(raw, state)
            switch type {
            case "page", "tab", "drillItem":
                return nil
            case "section":
                let present = row.children.filter { nodes[$0] != nil }
                if !present.isEmpty, !present.contains(where: shown) { return nil }
                // `locked` stays only while its `when` matches the state, so a decoded `locked` means "locked now".
                if case .object(let locked)? = props["locked"], !AppStateJSON.isLocked(state, locked["when"]) {
                    props["locked"] = nil
                }
                props["children"] = .array(row.children.compactMap(buildChild))
            case "items":
                // `missing`: the list's state path holds nothing (or null) yet; the renderer shows `missing.text`.
                if let state, case .object(let bind)? = raw["bind"], case .object(let map)? = bind["props"],
                   case .string(let path)? = map["items"] {
                    let value = AppStateJSON.read(state, path)
                    if value == nil || value == .null { props["loaded"] = .bool(false) }
                }
            case "tabs":
                props["tabs"] = .array(row.children.compactMap { tabId -> JSONValue? in
                    guard let tab = nodes[tabId], case .object(let raw) = tab.node, raw["type"] == .string("tab") else { return nil }
                    let t = AppStateJSON.resolve(raw, state)
                    return .object(["id": t["value"] ?? .string(tabId), "label": t["label"] ?? .string(""),
                                    "children": .array(tab.children.compactMap(buildChild))])
                })
            case "drillList":
                // The items are child rows of type `drillItem`: the row's `value` is the item id, its children the content.
                props["items"] = .array(row.children.compactMap { itemId -> JSONValue? in
                    guard let item = nodes[itemId], case .object(let raw) = item.node, raw["type"] == .string("drillItem"),
                          AppStateJSON.isShown(state, raw["show"]) else { return nil }
                    var t = AppStateJSON.resolve(raw, state)
                    t["id"] = t["value"] ?? .string(itemId)
                    t["type"] = nil
                    t["value"] = nil
                    t["children"] = .array(item.children.compactMap(buildChild))
                    return .object(t)
                })
            default:
                break
            }
            if case .object(let fields)? = value { props.merge(fields) { _, value in value } }
            props["id"] = .string(row.id)
            return .object(props)
        }
        let rootProps: [String: JSONValue]
        if case .object(let props)? = nodes[root]?.node { rootProps = props } else { rootProps = [:] }
        let filters = DataRequest.childFilters(of: rootProps, inheriting: [:])
        let list = JSONValue.array((nodes[root]?.children ?? []).compactMap { build($0, filters: filters) })
        return try UiLayoutDecoder.decoder.decode([LossyNode].self, from: JSONEncoder().encode(list)).compactMap(\.node)
    }
}
