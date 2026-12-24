import Foundation

// Невідомий control / kind від новішого сервера не валить рядок: control → .unsupported, kind → text.
// Запуск: scripts/check-unknown-control.sh
let path = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "packages/contracts/fixtures/ui-unknown-control.json"
func fail(_ m: String) -> Never { print("FAIL \(m)"); exit(1) }
do {
    let data = try Data(contentsOf: URL(fileURLWithPath: path))
    let root = try JSONSerialization.jsonObject(with: data) as! [String: Any]
    func raw(_ k: String) throws -> Data { try JSONSerialization.data(withJSONObject: root[k]!) }
    let dec = JSONDecoder()
    for k in ["item", "itemChoice"] {
        let item = try dec.decode(UiItem.self, from: raw(k))
        if item.control != .unsupported { fail("\(k): control is \(String(describing: item.control))") }
        if item.title.isEmpty { fail("\(k): title lost") }
    }
    let f = try dec.decode(UiFormField.self, from: raw("field"))
    if f.kind != "time" || f.label != "Час" { fail("field not decoded") }
    let i = try dec.decode(UiInput.self, from: raw("input"))
    if i.kind != .text { fail("input kind is \(i.kind)") }
    let timeInput = try dec.decode(UiInput.self, from: raw("timeInput"))
    if timeInput.kind != .time { fail("time input kind is \(timeInput.kind)") }
    print("ok unknown control, field kind, input kind")
} catch { print("error: \(error)"); exit(2) }
