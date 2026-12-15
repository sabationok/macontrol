import Foundation

/// Port of the pure functions of `contracts/src/state.ts`: the app keeps its AppState copy as raw JSON (the server
/// owns the shape), applies `state.patch` ops by path and resolves `show` / `bind` of a row before the row is decoded
/// into a render node. Same rules as the web: no path → visible / static value.
enum AppStateJSON {
    private static let forbidden: Set<String> = ["__proto__", "prototype", "constructor"]

    /// The value at a dotted path; nil when the path breaks.
    static func read(_ state: JSONValue?, _ path: String) -> JSONValue? {
        var node = state
        for key in path.split(separator: ".", omittingEmptySubsequences: false) {
            guard !forbidden.contains(String(key)), case .object(let object)? = node, let next = object[String(key)] else { return nil }
            node = next
        }
        return node
    }

    /// `readShowPath`: like `read`, but a null on the way is the value null, not a broken path (no session:
    /// `awake.session.phase` with `awake.session` = null reads as null, so phase nodes hide without a session).
    static func readShow(_ state: JSONValue?, _ path: String) -> JSONValue? {
        var node = state
        for key in path.split(separator: ".", omittingEmptySubsequences: false) {
            if case .null? = node { return .null }
            guard !forbidden.contains(String(key)), case .object(let object)? = node, let next = object[String(key)] else { return nil }
            node = next
        }
        return node
    }

    /// `applyStatePatch`: `set` by path, missing intermediate objects are created; a forbidden key drops the patch.
    static func apply(_ state: JSONValue, _ ops: [StatePatchOp]) -> JSONValue? {
        var next = state
        for op in ops {
            let keys = op.path.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
            if keys.contains(where: forbidden.contains) { return nil }
            next = set(next, keys[...], op.value)
        }
        return next
    }

    private static func set(_ node: JSONValue, _ keys: ArraySlice<String>, _ value: JSONValue) -> JSONValue {
        guard let key = keys.first else { return value }
        var object: [String: JSONValue] = if case .object(let o) = node { o } else { [:] }
        object[key] = set(object[key] ?? .null, keys.dropFirst(), value)
        return .object(object)
    }

    /// The key of a value for `show` / `bind`: nil — no path; `.some(nil)` — a value without a key (object, number).
    private static func key(_ value: JSONValue?) -> String?? {
        switch value {
        case nil: return nil
        case .null?: return .some("null")
        case .string(let s)?: return .some(s)
        case .bool(let b)?: return .some(b ? "true" : "false")
        default: return .some(nil)
        }
    }

    /// `isShown`: `{path, when}` or `{path, unless}`; no `show` or no path in the state → visible.
    static func isShown(_ state: JSONValue?, _ show: JSONValue?) -> Bool {
        guard case .object(let s)? = show, case .string(let path)? = s["path"], let state else { return true }
        guard let found = key(readShow(state, path)) else { return true }
        func list(_ name: String) -> [String]? {
            guard case .array(let items)? = s[name] else { return nil }
            return items.compactMap { if case .string(let v) = $0 { v } else { nil } }
        }
        if let when = list("when") { return found.map(when.contains) ?? false }
        if let unless = list("unless") { return found.map { !unless.contains($0) } ?? true }
        return true
    }

    /// `UiSection.locked.when`: the same rule as `isShown`, but only with a value on the path; no state, no path or
    /// null (no session) → not locked (an older server or a client without state never greys a section for good).
    static func isLocked(_ state: JSONValue?, _ when: JSONValue?) -> Bool {
        guard case .object(let w)? = when, case .string(let path)? = w["path"] else { return false }
        switch read(state, path) {
        case nil, .null?: return false
        default: return isShown(state, when)
        }
    }

    /// Settings are nested by key. Session controls read the draft until a session starts.
    static func readSetting(_ state: JSONValue?, _ ref: [String: JSONValue]) -> (value: JSONValue, hint: JSONValue?)? {
        guard case .string(let moduleId)? = ref["module"], case .string(let key)? = ref["key"] else { return nil }
        let module = moduleId == "system" ? "mac" : moduleId
        let suffix: String
        switch ref["power"] {
        case .string("ac")?: suffix = ".ac"
        case .string("battery")?: suffix = ".battery"
        case .string("current")?: suffix = read(state, "mac.power.source") == .string("battery") ? ".battery" : ".ac"
        default: suffix = ""
        }
        let path = key + suffix
        let session = ref["target"] == .string("session") && !key.hasPrefix("draft.")
        let found: JSONValue?
        if key.hasPrefix("draft.") {
            found = read(state, "\(module).\(path)")
        } else if session {
            found = read(state, "\(module).session.settings.\(path)") ?? read(state, "\(module).draft.settings.\(path)")
        } else {
            found = read(state, "\(module).settings.\(path)")
        }
        guard let found else { return nil }
        let hint = session ? read(state, "\(module).view.settings.\(key).hint") : nil
        if case .object(let object) = found, let on = object["on"] { return (on, hint) }
        return (found, hint)
    }

    /// A select shows strings: a number or a bool from the state becomes its text, as `String(value)` on the web.
    private static func text(_ value: JSONValue) -> JSONValue {
        switch value {
        case .number(let n): return .string(n.rounded() == n ? String(Int(n)) : String(n))
        case .bool(let b): return .string(b ? "true" : "false")
        case .null: return .string("null")
        default: return value
        }
    }

    /// `resolveSettingProps`: a `switch` / `select` node with `module` / `key`, a row's `control.setting` and a
    /// `tabs.setting` take their value (and a session hint) from the state.
    private static func resolveSetting(_ props: [String: JSONValue], _ state: JSONValue?) -> [String: JSONValue] {
        var next = props
        let type = props["type"]
        if type == .string("switch") || type == .string("select") || type == .string("input") {
            guard let found = readSetting(state, props) else { return props }
            next["value"] = type == .string("select") ? text(found.value) : found.value
            if let hint = found.hint { next["hint"] = hint }
        } else if type == .string("row") || type == .string("item"), case .object(var control)? = props["control"], case .object(let ref)? = control["setting"] {
            // `control` is on both rows and list items; only a row has a `hint` for the session caption.
            guard let found = readSetting(state, ref) else { return props }
            control["value"] = control["type"] == .string("select") ? text(found.value) : found.value
            next["control"] = .object(control)
            if let hint = found.hint, type == .string("row") { next["hint"] = hint }
        } else if type == .string("tabs"), case .object(let ref)? = props["setting"] {
            guard let found = readSetting(state, ref) else { return props }
            next["value"] = text(found.value)
        }
        return next
    }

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
    private static func resolveDict(_ props: [String: JSONValue], _ state: JSONValue) -> [String: JSONValue] {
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
    private static func resolveTimerSource(_ props: [String: JSONValue], _ state: JSONValue) -> [String: JSONValue] {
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

    /// `resolveNodeProps`: setting values from their own address, dictionaries, then state values into props
    /// (`{props}` / `{value}`; `value` on a row or item with a control goes into the control), component state into
    /// a switch's `value` / `disabled` and a button's `disabled`.
    static func resolve(_ raw: [String: JSONValue], _ state: JSONValue?) -> [String: JSONValue] {
        guard let state else { return raw }
        let props = resolveTimerSource(resolveDict(resolveSetting(raw, state), state), state)
        guard case .object(let bind)? = props["bind"] else { return props }
        var next = props
        // A row or item with a control: `value` goes into the control (a select with an action), as on the web.
        func put(_ prop: String, _ value: JSONValue) {
            if prop == "value", next["type"] == .string("row") || next["type"] == .string("item"), case .object(var control)? = next["control"] {
                control["value"] = value
                next["control"] = .object(control)
            } else {
                next[prop] = value
            }
        }
        if case .object(let map)? = bind["props"] {
            for (prop, path) in map where !forbidden.contains(prop) {
                if case .string(let p) = path, let value = read(state, p) { put(prop, value) }
            }
            return next
        }
        if case .string(let path)? = bind["value"], bind["component"] == nil {
            if let value = read(state, path) { put("value", value) }
            return next
        }
        guard case .string(let component)? = bind["component"], case .string(let path)? = bind["path"],
              let value = read(state, path) else { return props }
        var resolved: String? = if case .string(let f)? = bind["fallback"] { f } else { nil }
        if case .object(let map)? = bind["map"], let k = key(value) ?? nil, case .string(let mapped)? = map[k] { resolved = mapped }
        switch (component, resolved) {
        case ("switch", "on"?), ("switch", "off"?):
            let on = JSONValue.bool(resolved == "on")
            if next["type"] == .string("row"), case .object(var control)? = next["control"] {
                control["value"] = on
                next["control"] = .object(control)
            } else {
                next["value"] = on
            }
        case ("switch", "disabled"?), ("button", "disabled"?):
            if next["type"] == .string("row"), case .object(var control)? = next["control"] {
                control["disabled"] = .bool(true)
                next["control"] = .object(control)
            } else {
                next["disabled"] = .bool(true)
            }
        default:
            break
        }
        return next
    }
}

/// One `set` op of `state.patch`.
struct StatePatchOp: Decodable, Hashable {
    var path: String
    var value: JSONValue

    private enum Keys: String, CodingKey { case path, value }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        path = try c.decode(String.self, forKey: .path)
        // `"value": null` is a value (the session ended), not a missing key.
        value = try c.decodeIfPresent(JSONValue.self, forKey: .value) ?? .null
    }
}

/// `StateFull` / `StatePatch` on the socket (`{"type":"state.full","data":{rev,state,serverTime}}`). `serverTime`: the
/// server's clock in unix ms at sending (`ServerClock`).
struct StateFullMessage: Decodable { var rev: Int; var state: JSONValue; var serverTime: Double? }
struct StatePatchMessage: Decodable { var rev: Int; var ops: [StatePatchOp]; var serverTime: Double? }

/// `UiNotify`: a toast the server decided on (session restarted, stopped).
struct UiNotify: Decodable, Hashable {
    enum Kind: String, Decodable { case info, success, warning, error }
    var kind: Kind
    var title: String
    var detail: String?

    private enum Keys: String, CodingKey { case kind, title, detail }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        // A new kind from a newer server is drawn as info, not dropped.
        kind = (try? c.decode(Kind.self, forKey: .kind)) ?? .info
        title = try c.decode(String.self, forKey: .title)
        detail = try c.decodeIfPresent(String.self, forKey: .detail)
    }
}
