// TEMP umbra shim — target: Umbra/Molecules/JsonViewer
// TEMP app shim — target: Umbra `JsonViewer(value:)` (swift-umbra-lib). TODO(cleanup): upstream it to the lib with the
// next batch (the lib takes plain JSON, not the app's `JSONValue`), then delete this file.
import AppKit
import SwiftUI

/// Port of the web shim `ui-shim/JsonViewer.tsx`: a tree with folding, search by path (`awake.session`), copy of a
/// path or a value, and a tree / raw switch. Same labels as the web shim.
struct JsonViewer: View {
    let value: JSONValue?
    var empty: String = "Порожньо"
    var openDepth: Int = 1
    @State private var mode = "tree"
    @State private var query = ""
    @Environment(\.umbra) private var theme

    var body: some View {
        if let value, value != .null {
            let path = query.trimmingCharacters(in: .whitespaces)
            let shown = JsonViewer.at(value, path)
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 8) {
                    SearchField(text: $query, placeholder: "Шлях: awake.session")
                    ChoiceSwitch(fill: false, selection: $mode, options: [Option("tree", "Дерево"), Option("raw", "Текст")])
                    IconButton("doc.on.doc", label: "Копіювати JSON") { JsonViewer.copy(shown.map(JsonViewer.text) ?? "") }
                }
                if let shown {
                    if mode == "raw" {
                        ScrollView(.horizontal) {
                            Text(JsonViewer.text(shown)).font(Umbra.Font.mono).textSelection(.enabled)
                                .foregroundStyle(theme.palette.fg2)
                        }
                    } else {
                        JsonTree(value: shown, path: path, openDepth: openDepth)
                    }
                } else {
                    Text("Шляху немає").font(Umbra.Font.sm).foregroundStyle(theme.palette.fg3)
                }
            }
        } else {
            Text(empty).font(Umbra.Font.sm).foregroundStyle(theme.palette.fg3)
        }
    }

    /// The value at `a.b[0].c`; nil — no such path.
    static func at(_ value: JSONValue, _ path: String) -> JSONValue? {
        guard !path.isEmpty else { return value }
        let keys = path.replacingOccurrences(of: "[", with: ".").replacingOccurrences(of: "]", with: "")
            .split(separator: ".").map(String.init)
        var node: JSONValue? = value
        for key in keys {
            switch node {
            case .object(let map)?: node = map[key]
            case .array(let list)?: node = Int(key).flatMap { list.indices.contains($0) ? list[$0] : nil }
            default: return nil
            }
        }
        return node
    }

    static func text(_ value: JSONValue) -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        return (try? encoder.encode(value)).flatMap { String(data: $0, encoding: .utf8) } ?? ""
    }

    static func copy(_ text: String) {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
    }
}

/// The tree: one row per key, branches fold; the first `openDepth` levels start open.
private struct JsonTree: View {
    let value: JSONValue
    let path: String
    let openDepth: Int

    var body: some View {
        LazyVStack(alignment: .leading, spacing: 0) {
            switch value {
            case .object, .array:
                ForEach(JsonTree.children(value, path), id: \.path) { child in
                    JsonTreeNode(name: child.name, value: child.value, path: child.path, depth: 0, openDepth: openDepth)
                }
            default:
                JsonLeaf(value: value)
            }
        }
    }

    struct Child { let name: String; let value: JSONValue; let path: String }

    static func children(_ value: JSONValue, _ path: String) -> [Child] {
        switch value {
        case .object(let map):
            return map.keys.sorted().map { Child(name: $0, value: map[$0]!, path: path.isEmpty ? $0 : "\(path).\($0)") }
        case .array(let list):
            return list.enumerated().map { Child(name: String($0.offset), value: $0.element, path: "\(path)[\($0.offset)]") }
        default:
            return []
        }
    }
}

private struct JsonTreeNode: View {
    let name: String
    let value: JSONValue
    let path: String
    let depth: Int
    let openDepth: Int
    @State private var open: Bool?
    @Environment(\.umbra) private var theme

    var body: some View {
        let p = theme.palette
        let isOpen = open ?? (depth < openDepth)
        switch value {
        case .object, .array:
            let children = JsonTree.children(value, path)
            let meta = if case .array = value { "[\(children.count)]" } else { "{\(children.count)}" }
            HStack(spacing: 6) {
                Image(systemName: "chevron.right").font(.system(size: 10, weight: .semibold))
                    .rotationEffect(.degrees(isOpen ? 90 : 0)).foregroundStyle(p.fg3)
                Text(name).font(Umbra.Font.mono).foregroundStyle(p.fg)
                Text(meta).font(Umbra.Font.mono).foregroundStyle(p.fg3)
                Spacer(minLength: 0)
                IconButton("doc.on.doc", label: "Копіювати шлях") { JsonViewer.copy(path) }
            }
            .padding(.leading, CGFloat(depth) * 14)
            .contentShape(Rectangle())
            .onTapGesture { open = !isOpen }
            if isOpen {
                ForEach(children, id: \.path) { child in
                    JsonTreeNode(name: child.name, value: child.value, path: child.path, depth: depth + 1, openDepth: openDepth)
                }
            }
        default:
            HStack(spacing: 4) {
                Text("\(name):").font(Umbra.Font.mono).foregroundStyle(p.fg)
                JsonLeaf(value: value)
                Spacer(minLength: 0)
                IconButton("doc.on.doc", label: "Копіювати значення") {
                    let text = if case .string(let s) = value { s } else { JsonViewer.text(value) }
                    JsonViewer.copy(text)
                }
            }
            .padding(.leading, CGFloat(depth) * 14 + 16)
        }
    }
}

private struct JsonLeaf: View {
    let value: JSONValue
    @Environment(\.umbra) private var theme

    var body: some View {
        let p = theme.palette
        switch value {
        case .string(let s): Text("\"\(s)\"").font(Umbra.Font.mono).foregroundStyle(p.ok).lineLimit(3).textSelection(.enabled)
        case .null: Text("null").font(Umbra.Font.mono).foregroundStyle(p.fg3)
        default: Text(JsonViewer.text(value)).font(Umbra.Font.mono).foregroundStyle(p.accent).textSelection(.enabled)
        }
    }
}
