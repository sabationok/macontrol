import Foundation

extension AppStateJSON {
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
    static func text(_ value: JSONValue) -> JSONValue {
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
