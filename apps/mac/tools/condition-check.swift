import Foundation

// Run apps/mac/tools/check-condition.sh from any directory.
struct Vector: Decodable {
    enum Kind: String, Decodable { case eval, disabled, visible }
    let name: String
    let kind: Kind
    let state: JSONValue
    let draft: JSONValue?
    let condition: UiCondition?
    let conditions: [UiCondition]?
    let expect: Bool
}

let path = CommandLine.arguments.dropFirst().first ?? "packages/contracts/fixtures/conditions.json"
do {
    let vectors = try JSONDecoder().decode([Vector].self, from: Data(contentsOf: URL(fileURLWithPath: path)))
    var failed = 0
    for v in vectors {
        let source = ConditionSource(state: v.state, draft: v.draft)
        let result: Bool?
        switch v.kind {
        case .eval: result = v.condition.map(source.evalCondition)
        case .disabled: result = source.nodeView(visibleIf: nil, disableIf: v.conditions).disabled
        case .visible: result = source.nodeView(visibleIf: v.conditions, disableIf: nil).visible
        }
        if result != v.expect {
            print("FAIL \(v.name) expected \(v.expect), got \(String(describing: result))")
            failed += 1
        }
    }
    print(failed == 0 ? "ok \(vectors.count) vectors" : "\(failed) failed")
    exit(failed == 0 ? 0 : 1)
} catch { print("error: \(error)"); exit(2) }
