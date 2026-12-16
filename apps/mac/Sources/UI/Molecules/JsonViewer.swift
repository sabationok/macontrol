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
    /// A flat view of the same content (one row per id), searched by id; nil — no such view.
    var indexValue: JSONValue?
    /// The views to switch between («Дерево | Індекс | Текст»); the default is «Дерево | Текст». `text` is the raw JSON.
    var views: [Option<String>]?
    var startView: String?
    /// A separate switch of how much is shown (it is not a view) and a line above the viewer.
    var levels: [Option<String>]?
    var level: Binding<String>?
    var note: String?
    @State private var mode: String?
    @State private var query = ""
    @Environment(\.umbra) private var theme

    var body: some View {
        if let value, value != .null {
            let needle = query.trimmingCharacters(in: .whitespaces)
            let isIndex = current == "index" && indexValue != nil
            // The index is searched by id (ids hold dots, so not a path); the other views by path.
            let path = isIndex ? "" : needle
            let shown = isIndex ? JsonViewer.matching(indexValue ?? value, needle) : JsonViewer.at(value, path)
            let raw = current == "text" || current == "raw"
            VStack(alignment: .leading, spacing: 10) {
                if let level { ChoiceSwitch(fill: true, selection: level, options: levels ?? []) }
                HStack(spacing: 8) {
                    SearchField(text: $query, placeholder: isIndex ? "Ідентифікатор" : "Шлях: awake.session")
                    ChoiceSwitch(fill: false, selection: modeBinding, options: views ?? [Option("tree", "Дерево"), Option("text", "Текст")])
                    IconButton("doc.on.doc", label: "Копіювати JSON") { JsonViewer.copy(shown.map(JsonViewer.text) ?? "") }
                }
                if let note { Text(note).font(Umbra.Font.sm).foregroundStyle(theme.palette.fg3) }
                if let shown {
                    // `.u-json-tree` / `.u-json-raw`: surface-2, radius sm, 8 pt inside, scrolls inside.
                    ScrollView([.horizontal, .vertical]) {
                        Group {
                            if raw {
                                Text(JsonViewer.text(shown)).font(Umbra.Font.mono).textSelection(.enabled)
                                    .foregroundStyle(theme.palette.fg2)
                            } else {
                                JsonTree(value: shown, path: path, openDepth: openDepth)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .topLeading)
                        .padding(8)
                    }
                    .frame(maxHeight: 520)
                    .background(theme.palette.surface2, in: RoundedRectangle(cornerRadius: Radius.sm, style: .continuous))
                } else {
                    Text("Шляху немає").font(Umbra.Font.sm).foregroundStyle(theme.palette.fg3).padding(.horizontal, 14).padding(.vertical, 12)
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 10) {
                if let level { ChoiceSwitch(fill: true, selection: level, options: levels ?? []) }
                Text(empty).font(Umbra.Font.sm).foregroundStyle(theme.palette.fg3)
                    .padding(.horizontal, 14).padding(.vertical, 12)
                    .frame(maxWidth: .infinity, alignment: .topLeading)
            }
        }
    }

    private var current: String { mode ?? startView ?? "tree" }

    private var modeBinding: Binding<String> {
        Binding(get: { current }, set: { mode = $0 })
    }

    /// The index rows whose id holds `query` (any case); all of them without a query.
    static func matching(_ rows: JSONValue, _ query: String) -> JSONValue? {
        guard !query.isEmpty, case .object(let map) = rows else { return rows }
        return .object(map.filter { $0.key.localizedCaseInsensitiveContains(query) })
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

    /// `--json-row-h`: the tree row height; the copy button is a square of it.
    static let rowHeight: CGFloat = 20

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
    @State private var hovering = false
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
                CopyReveal(label: "Копіювати шлях", shown: hovering) { JsonViewer.copy(path) }
                Spacer(minLength: 0)
            }
            .frame(minHeight: JsonViewer.rowHeight)
            .padding(.leading, CGFloat(depth) * 14)
            .contentShape(Rectangle())
            .onHover { hovering = $0 }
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
                CopyReveal(label: "Копіювати значення", shown: hovering) {
                    let text = if case .string(let s) = value { s } else { JsonViewer.text(value) }
                    JsonViewer.copy(text)
                }
                Spacer(minLength: 0)
            }
            .frame(minHeight: JsonViewer.rowHeight)
            .padding(.leading, CGFloat(depth) * 14 + 16)
            .contentShape(Rectangle())
            .onHover { hovering = $0 }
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

/// The row's copy button (`.u-json-row .u-icon-btn` + `.u-hover-reveal`): a square of the row height, invisible until
/// the row is hovered or the button has keyboard focus; it stays hit-testable and reachable by accessibility.
private struct CopyReveal: View {
    let label: String
    let shown: Bool
    let action: () -> Void
    @FocusState private var focused: Bool
    @State private var hovering = false
    @Environment(\.umbra) private var theme

    var body: some View {
        let p = theme.palette
        Button(action: action) {
            Image(systemName: "doc.on.doc").font(.system(size: 10, weight: .medium))
                .frame(width: JsonViewer.rowHeight, height: JsonViewer.rowHeight)
                .foregroundStyle(hovering ? p.fg : p.fg2)
                .background(hovering ? p.surface3 : .clear, in: RoundedRectangle(cornerRadius: Radius.sm))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .focused($focused)
        .onHover { hovering = $0 }
        .opacity(shown || focused || hovering ? 1 : 0)
        .animation(.easeOut(duration: 0.15), value: shown || focused || hovering)
        .help(label)
        .accessibilityLabel(label)
    }
}
