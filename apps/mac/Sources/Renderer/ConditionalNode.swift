import SwiftUI

/// State-only changes need to invalidate conditional views even when the bound page is unchanged.
final class ConditionState: ObservableObject {
    @Published var value: JSONValue?
}

private enum ConditionModuleKey: EnvironmentKey {
    static let defaultValue: String? = nil
}

extension EnvironmentValues {
    var conditionModule: String? {
        get { self[ConditionModuleKey.self] }
        set { self[ConditionModuleKey.self] = newValue }
    }
}

struct ConditionalNode<Content: View>: View {
    let visibleIf: [UiCondition]?
    let disableIf: [UiCondition]?
    let send: SendEvent
    @ViewBuilder let content: (@escaping SendEvent) -> Content
    @EnvironmentObject private var state: ConditionState
    @Environment(\.conditionModule) private var module
    @ObservedObject private var draft = SessionDraft.shared

    var body: some View {
        let usesDraft = visibleIf?.contains { $0.scope == .draft } == true ||
            disableIf?.contains { $0.scope == .draft } == true
        let local = usesDraft ? module.map { draft.conditionDraft(module: $0, state: state.value) } : nil
        let source = ConditionSource(state: state.value, draft: local)
        let view = source.nodeView(visibleIf: visibleIf, disableIf: disableIf)
        if view.visible {
            let disabled = view.disabled == true
            content({ event in if !disabled { send(event) } })
                .disabled(disabled)
                .allowsHitTesting(!disabled)
        } else {
            EmptyView()
        }
    }
}

/// Keep the gate outside page panels and summary tiles as well as ordinary rows.
struct NodeGate<Content: View>: View {
    let node: UiNode
    let send: SendEvent
    @ViewBuilder let content: (UiNode, @escaping SendEvent) -> Content

    var body: some View {
        if case .conditional(let inner, let visible, let disable) = node {
            ConditionalNode(visibleIf: visible, disableIf: disable, send: send) { guarded in
                content(inner, guarded)
            }
        } else {
            content(node, send)
        }
    }
}
