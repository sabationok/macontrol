import Foundation

/// Pure twin of contracts/src/condition.ts. A missing path is nil, a present null is .null.
struct ConditionSource {
    let state: JSONValue?
    var draft: JSONValue? = nil

    static func readPath(_ root: JSONValue?, _ path: String) -> JSONValue? {
        var current = root
        for key in path.components(separatedBy: ".") {
            switch current {
            case .object(let fields): current = fields[key]
            case .array(let values):
                if key == "length" { current = .number(Double(values.count)) }
                else if let i = Int(key), String(i) == key, values.indices.contains(i) { current = values[i] }
                else { return nil }
            default: return nil
            }
        }
        return current
    }

    func evalCondition(_ condition: UiCondition) -> Bool {
        let local = condition.scope == .draft ? Self.readPath(draft, condition.path) : nil
        let actual = local ?? Self.readPath(state, condition.path)
        func equals(_ expected: JSONValue?) -> Bool {
            // Separately decoded objects and arrays never share JS reference identity.
            switch actual {
            case .none, .object, .array: return false
            case .string(let lhs):
                guard case .string(let rhs) = expected else { return false }
                return lhs.utf8.elementsEqual(rhs.utf8)
            default: return actual == expected
            }
        }
        switch condition.op {
        case .eq: return equals(condition.value)
        case .neq: return !equals(condition.value)
        case .in, .nin:
            let match: Bool
            if case .array(let list) = condition.value { match = list.contains { equals($0) } }
            else { match = equals(condition.value) }
            return condition.op == .in ? match : !match
        case .truthy, .falsy:
            let truthy: Bool
            switch actual {
            case nil, .null, .bool(false), .number(0), .string(""): truthy = false
            default: truthy = true
            }
            return condition.op == .truthy ? truthy : !truthy
        case nil: return false
        }
    }

    func isVisible(_ conditions: [UiCondition]?) -> Bool { conditions?.allSatisfy(evalCondition) ?? true }
    func isDisabled(_ conditions: [UiCondition]?) -> Bool { conditions?.contains(where: evalCondition) ?? false }

    struct NodeView: Equatable {
        let visible: Bool
        let disabled: Bool?
        static let hidden = Self(visible: false, disabled: nil)
        static let shown = Self(visible: true, disabled: false)
        static let shownDisabled = Self(visible: true, disabled: true)
    }

    func nodeView(visibleIf: [UiCondition]?, disableIf: [UiCondition]?) -> NodeView {
        guard isVisible(visibleIf) else { return .hidden }
        return isDisabled(disableIf) ? .shownDisabled : .shown
    }
}
