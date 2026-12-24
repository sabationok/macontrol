/// One independent action in a choice row (packages/contracts/src/ui.ts).
struct UiChoiceOption: Decodable, Hashable, Identifiable {
    let id: String
    let label: String
    let action: UiAction
}
