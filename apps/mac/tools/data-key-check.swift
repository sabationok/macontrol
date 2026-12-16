import Foundation

// Перевіряє DataRequest.key за спільними векторами packages/contracts/fixtures/data-request-key.json
// (ті самі вектори перевіряє TS-функція dataRequestKey). Запуск: scripts/check-data-key.sh
let path = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "packages/contracts/fixtures/data-request-key.json"
struct Vector: Decodable { let source: String; let query: [String: JSONValue]; let key: String }
do {
    let vectors = try JSONDecoder().decode([Vector].self, from: Data(contentsOf: URL(fileURLWithPath: path)))
    var failed = 0
    for v in vectors {
        let got = DataRequest(source: v.source, query: v.query).key
        if got != v.key { failed += 1; print("FAIL \(v.key) ← \(got)") }
    }
    print(failed == 0 ? "ok \(vectors.count) vectors" : "\(failed) failed")
    exit(failed == 0 ? 0 : 1)
} catch { print("error: \(error)"); exit(2) }
