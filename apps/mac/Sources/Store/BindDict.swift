import Foundation

extension AppStateJSON {
    /// The dictionary id is `<module>.<key>`.
    private static func dictEntry(_ state: JSONValue, _ kind: String, _ id: JSONValue?) -> [JSONValue]? {
        guard case .string(let id)? = id, let dot = id.firstIndex(of: "."), dot != id.startIndex else { return nil }
        let moduleId = id[..<dot]
        let module = moduleId == "system" ? "mac" : String(moduleId)
        let key = id[id.index(after: dot)...]
        guard !key.isEmpty, case .array(let entry)? = read(state, "\(module).\(kind).\(key)") else { return nil }
        return entry
    }

    /// `fillPath`: `{key}` in a path → the value from the node's `dict.params`.
    private static func fillPath(_ path: String, _ params: [String: JSONValue]) -> String {
        var out = path
        for (key, value) in params {
            let text: String
            switch value {
            case .string(let s): text = s
            case .number(let n): text = n.rounded() == n ? String(Int(n)) : String(n)
            default: continue
            }
            out = out.replacingOccurrences(of: "{\(key)}", with: text)
        }
        return out
    }

    /// `resolveDictProps`: options from `dict.options` into a row's control (or a select itself), actions from
    /// `dict.actions` filtered by the ids at `dict.available`, with the node's `dict.params` merged into each action;
    /// form fields with `bind` take their value from the state. No dictionary → the layout's own values.
    static func resolveDict(_ props: [String: JSONValue], _ state: JSONValue) -> [String: JSONValue] {
        var next = props
        var params: [String: JSONValue] = [:]
        if case .object(let ref)? = props["dict"] {
            if case .object(let p)? = ref["params"] { params = p }
            if let options = dictEntry(state, "options", ref["options"]) {
                if case .object(var control)? = next["control"] {
                    control["options"] = .array(options)
                    next["control"] = .object(control)
                } else if next["type"] == .string("select") {
                    next["options"] = .array(options)
                }
            }
            if let all = dictEntry(state, "actions", ref["actions"]) {
                var items = all
                if case .string(let path)? = ref["available"], case .array(let ids)? = read(state, path) {
                    items = all.filter { item in
                        guard case .object(let o) = item, let id = o["id"] else { return false }
                        return ids.contains(id)
                    }
                }
                next["actions"] = .array(items.map { item in
                    guard !params.isEmpty, case .object(var o) = item, case .object(var action)? = o["action"] else { return item }
                    var merged: [String: JSONValue] = if case .object(let p)? = action["params"] { p } else { [:] }
                    for (k, v) in params { merged[k] = v }
                    action["params"] = .object(merged)
                    o["action"] = .object(action)
                    return .object(o)
                })
            }
        }
        if case .array(let actions)? = next["actions"] {
            next["actions"] = .array(actions.map { resolveFormValues($0, state, params) })
        }
        // A row's gear and a picker's gears (`actions` keyed `<group>.<option>`): form fields take their values from the state.
        if case .object? = next["gear"], let gear = next["gear"] { next["gear"] = resolveFormValues(gear, state, params) }
        if next["type"] == .string("picker"), case .object(let table)? = next["actions"] {
            next["actions"] = .object(table.mapValues { resolveFormValues($0, state, params) })
        }
        return next
    }

    /// `resolveFormValues`: the fields of an action's form with `bind` take their value (a string or a number as text) and
    /// `subtitleBind` fills the subtitle, both from the state.
    private static func resolveFormValues(_ item: JSONValue, _ state: JSONValue, _ params: [String: JSONValue]) -> JSONValue {
        guard case .object(var o) = item, case .object(var form)? = o["form"] else { return item }
        if case .array(let fields)? = form["fields"] {
            form["fields"] = .array(fields.map { field in
                guard case .object(var f) = field, case .string(let path)? = f["bind"],
                      let value = read(state, fillPath(path, params)) else { return field }
                switch value {
                case .string, .number: f["value"] = text(value)
                default: return field
                }
                return .object(f)
            })
        }
        if case .string(let path)? = form["subtitleBind"], case .string(let subtitle)? = read(state, fillPath(path, params)) {
            form["subtitle"] = .string(subtitle)
        }
        o["form"] = .object(form)
        return .object(o)
    }

    /// A timer with `sources` (owner, 2026-12-10): the first source whose `when` matches the state (as `show`; none —
    /// always) goes into `source`, with its state paths already read (`until`, `from`, `remaining`, `plan`). The
    /// renderer's `TimerModel` then needs no state, only the session draft and the clock.
    static func resolveTimerSource(_ props: [String: JSONValue], _ state: JSONValue) -> [String: JSONValue] {
        guard props["type"] == .string("timer"), case .array(let sources)? = props["sources"] else { return props }
        let picked = sources.first { source in
            guard case .object(let o) = source else { return false }
            return o["when"] == nil || isShown(state, o["when"])
        }
        guard case .object(let source)? = picked, case .object(let variant)? = source["variant"] else { return props }
        var resolved = variant
        if let tone = source["tone"] { resolved["tone"] = tone }
        for (field, key) in [("until", "until"), ("from", "from"), ("remaining", "remaining"), ("plan", "plan")] {
            guard case .string(let path)? = variant[field] else { continue }
            resolved[key] = read(state, path) ?? .null
        }
        var next = props
        next["source"] = .object(resolved)
        return next
    }
}
