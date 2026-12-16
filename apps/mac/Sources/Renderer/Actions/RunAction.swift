import AppKit
import SwiftUI

/// Port of `web/src/sdui/use-run-action.tsx`: an action with a confirm or a form. Nodes call `run`; the shell
/// draws the pending one as an Umbra dialog (`runActionDialog`), the same `Dialog` / `FormDialog` the web shows.
struct RunnableAction {
    var label: String
    /// nil for a link button (`link`) and for a broken one: nothing is sent.
    var action: UiAction?
    var variant: ButtonVariant
    var confirm: UiConfirm?
    var form: UiForm?
    /// A link button: opened in the default browser, the server gets nothing.
    var link: URL?
    /// A window button: a window of index pages opens (`PageWindows`), the server gets nothing.
    var window: UiWindowRef?
    /// «Старт» / «Продовжити»: the module's session draft goes with the action (`SessionDraft`).
    var draft = false
    /// `"touchId"`: the owner proves with Touch ID before the form or confirm opens (`RunAction.run`).
    var auth: String?
}

/// The server's Touch ID grant for one protected action (`<module>.live.proof`): sent back with the form as `proof`.
struct OwnerProof: Hashable {
    var module: String
    var action: String
    var id: String
}

/// As web `fromButton`: only filled and destructive differ, the rest is the bordered default; the confirm text gets
/// the button's label as title and OK.
func fromButton(_ button: UiButton) -> RunnableAction {
    if let window = button.window {
        return RunnableAction(label: button.label, action: nil, variant: button.variant.umbra, window: window)
    }
    if button.href != nil {
        return RunnableAction(label: button.label, action: nil, variant: button.variant.umbra, link: button.link)
    }
    return RunnableAction(label: button.label, action: button.action, variant: button.variant.umbra,
                          confirm: button.confirm.map { UiConfirm(title: button.label, text: $0, ok: button.label) },
                          draft: button.draft ?? false)
}

func fromMenuItem(_ item: UiMenuItem) -> RunnableAction {
    RunnableAction(label: item.label, action: item.action, variant: item.variant.umbra, confirm: item.confirm,
                   form: item.form, auth: item.auth)
}

/// `useRunAction`: holds the action waiting for a confirm or a form, and fires it with the form's values as params.
@MainActor
final class RunAction: ObservableObject {
    struct Pending {
        var item: RunnableAction
        var send: SendEvent?
        var submit: (([String: String]) -> Void)?
        /// The Touch ID grant id for a protected action; sent with the form as `proof`.
        var proof: String?
    }

    @Published var pending: Pending?
    /// Modal sheets open now (`ModalSection`): the dialog is drawn inside the top sheet, not also over the window below.
    @Published private(set) var sheets = 0

    func sheet(opened: Bool) { sheets = max(0, sheets + (opened ? 1 : -1)) }
    /// Touch ID asked on the server for this action; the form opens when its grant arrives (`proofArrived`).
    private var awaiting: Pending?

    func run(_ item: RunnableAction, send: @escaping SendEvent) {
        if let window = item.window {
            PageWindows.open(window)
        } else if let link = item.link {
            NSWorkspace.shared.open(link)
        } else if item.auth == "touchId", var action = item.action {
            // Touch ID first (the server asks it and grants `proof`), then the form or confirm. Nothing opens before.
            action.params = (action.params ?? [:]).merging(["step": .string("prove")]) { $1 }
            awaiting = Pending(item: item, send: send)
            send(.action(action, value: []))
        } else if item.confirm != nil || item.form != nil {
            pending = Pending(item: item, send: send)
        } else if let action = item.action {
            send(Self.event(action, item))
        }
    }

    /// The action, with its module's session draft when the button carries `draft`.
    private static func event(_ action: UiAction, _ item: RunnableAction) -> UiEvent {
        .action(action, value: item.draft ? SessionDraft.shared.take(action.module) : [])
    }

    /// The server's grant came (or went): opens the waiting form for its action; a cleared grant changes nothing.
    func proofArrived(_ proof: OwnerProof?) {
        guard let proof, let waiting = awaiting, let action = waiting.item.action,
              proof.action == "\(action.module).\(action.name)" else { return }
        awaiting = nil
        pending = Pending(item: waiting.item, send: waiting.send, proof: proof.id)
    }

    func present(_ form: UiForm, submit: @escaping ([String: String]) -> Void) {
        let item = RunnableAction(label: form.title ?? "", variant: .default, form: form)
        pending = Pending(item: item, submit: submit)
    }

    func fire(_ extra: [String: String] = [:]) {
        guard let pending else { return }
        if let submit = pending.submit {
            self.pending = nil
            submit(extra)
            return
        }
        guard var action = pending.item.action else { return }
        var values = extra
        if let proof = pending.proof { values["proof"] = proof }
        if !values.isEmpty {
            action.params = (action.params ?? [:]).merging(values.mapValues { .string($0) }) { $1 }
        }
        self.pending = nil
        pending.send?(Self.event(action, pending.item))
    }

    func close() { pending = nil }
}

extension View {
    /// The pending action's dialog: the form when there is one, else the confirm.
    func runActionDialog(_ runner: RunAction) -> some View {
        modifier(RunActionDialog(runner: runner))
    }
}

private struct RunActionNestedKey: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    /// Set inside a modal sheet: the `runActionDialog` there draws the pending dialog; the outer one stays silent.
    var runActionNested: Bool {
        get { self[RunActionNestedKey.self] }
        set { self[RunActionNestedKey.self] = newValue }
    }
}

private struct RunActionDialog: ViewModifier {
    @ObservedObject var runner: RunAction
    @Environment(\.runActionNested) private var nested
    @State private var values: [String: String] = [:]
    @State private var touched = false

    private var item: RunnableAction? { runner.pending?.item }
    /// The fields the invoking action's params allow (`show` over `ctx`); hidden ones are neither checked nor sent.
    private var visibleFields: [UiFormField] { item?.form?.visible(for: item?.action?.params) ?? [] }
    private var presented: Binding<Bool> {
        Binding(get: { runner.pending != nil && (nested || runner.sheets == 0) }, set: { if !$0 { runner.close() } })
    }

    func body(content: Content) -> some View {
        content
            .umbraDialog(isPresented: presented, title: item?.form?.title ?? item?.confirm?.title ?? item?.label ?? "") {
                if let form = item?.form {
                    FormFields(form: form, fields: visibleFields, values: $values, touched: touched,
                               ctx: item?.action?.params, send: runner.pending?.send)
                } else if let text = item?.confirm?.text {
                    Text(text)
                }
            } actions: {
                if let item {
                    Button("Скасувати") { runner.close() }.buttonStyle(.umbra(.ghost))
                    if let form = item.form {
                        Button(form.submit ?? "Зберегти") {
                            touched = true
                            let fields = form.visible(for: item.action?.params)
                            if FormFields.errors(fields, values).isEmpty {
                                // An `action` row sends nothing of its own into the form's submit.
                                runner.fire(values.filter { key, _ in fields.contains { $0.name == key && $0.kind != "action" } })
                            }
                        }
                        .buttonStyle(.umbra(.accent))
                    } else {
                        Button(item.confirm?.ok ?? "Так") { runner.fire() }
                            .buttonStyle(.umbra(item.variant == .default ? .accent : item.variant))
                    }
                }
            }
            .onChange(of: runner.pending?.item.label) { _ in
                touched = false
                values = Dictionary(visibleFields.map {
                    ($0.name, $0.value ?? $0.options?.first?.value ?? "")
                }, uniquingKeysWith: { _, last in last })
            }
    }
}
