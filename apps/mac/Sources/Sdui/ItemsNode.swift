import SwiftUI

/// Port of the web `ItemsNode`: one list of item cards with, over it, a toolbar (view «tabs | list», «порядок»,
/// search) and the group tabs (`groupBy`, a second level from `then`). Groups, query, order and view are this
/// client's state; the records and every rule of what they are come from the server. The view is remembered per
/// node id (`macontrol:items-view:<id>`, as the web's localStorage key).
/// The body is several views in a row (toolbar, tabs, cards), so inside a `Panel` each gets its own hairline, as
/// `.u-panel > * + *` on the web.
struct ItemsNode: View {
    let node: UiItems
    let send: SendEvent
    @State private var group = ""
    @State private var subgroup = ""
    @State private var query = ""
    @State private var sortId: String?
    @State private var storedView: String?
    @EnvironmentObject private var runner: RunAction

    private var viewKey: String { "macontrol:items-view:\(node.id)" }
    private var views: UiItems.GroupBy.Views? { node.groupBy?.views }
    private var view: String { views == nil ? "tabs" : storedView ?? UserDefaults.standard.string(forKey: viewKey) ?? "tabs" }
    private var groupBy: UiItems.GroupBy? { view == "list" ? nil : node.groupBy }
    private var sorts: [UiItems.Sort] { node.sorts ?? [] }
    private var sort: UiItems.Sort? { sorts.first { $0.id == sortId } ?? sorts.first ?? node.sort }

    var body: some View {
        let groupBy = groupBy
        let groups = groupBy.map { ItemGroups.make(node.items, $0) } ?? []
        let current = ItemGroups.pick(groups, group, groupBy)
        let inGroup = groupBy != nil && !current.isEmpty
            ? node.items.filter { $0.text(at: groupBy!.by) == current } : node.items
        let then = groupBy?.then
        let subgroups = then.map { ItemGroups.make(inGroup, $0) } ?? []
        let currentSub = subgroups.filter { !$0.disabled }.count > 1 ? ItemGroups.pick(subgroups, subgroup, then) : ""
        let shown = filtered(inGroup, then: then, sub: currentSub)

        if !node.loaded, let missing = node.missing {
            EmptyState(missing.text, symbol: "icloud.slash") {
                if let reload = missing.reload {
                    Button(reload.label) { runner.run(fromButton(reload), send: send) }
                        .buttonStyle(.umbra(size: .small))
                        .disabled(reload.disabled ?? false)
                }
            }
        } else if node.items.isEmpty && node.groupBy?.values == nil {
            if let empty = node.empty { EmptyState(empty, symbol: "tray") }
        } else {
            if views != nil || sorts.count > 1 || node.search != nil { toolbar }
            if groups.count > 1 {
                VStack(alignment: .leading, spacing: 8) {
                    GroupPicker(groups: groups, label: groupBy?.all ?? "Група",
                                selection: Binding(get: { current }, set: { group = $0; subgroup = "" }))
                    if !currentSub.isEmpty {
                        GroupPicker(groups: subgroups, label: then?.all ?? "Підгрупа",
                                    selection: Binding(get: { currentSub }, set: { subgroup = $0 }))
                    }
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            if shown.isEmpty {
                EmptyState(query.isEmpty ? node.empty ?? "Нічого не знайдено" : "Нічого не знайдено", symbol: "tray")
            } else {
                ForEach(shown, id: \.id) { item in
                    ItemNode(node: view == "list" ? withViewTag(item) : item, send: send)
                }
            }
        }
    }

    private var toolbar: some View {
        HStack(spacing: 8) {
            if let views {
                Segmented(selection: Binding(get: { view }, set: { next in
                    storedView = next
                    UserDefaults.standard.set(next, forKey: viewKey)
                }), options: [Option("tabs", views.tabs), Option("list", views.list)])
                .fixedSize()
            }
            if sorts.count > 1 {
                SortPicker(sorts: sorts, selection: Binding(get: { sort?.id ?? "" }, set: { sortId = $0 }))
            }
            if let search = node.search {
                SearchField(text: $query, placeholder: search.placeholder ?? "Пошук")
                    .frame(minWidth: 140, maxWidth: .infinity)
            } else {
                Spacer(minLength: 0)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
    }

    /// Subgroup, then search (substring in `search.by`, case-insensitive, uk), then the order.
    private func filtered(_ items: [UiItem], then: UiItems.GroupBy?, sub: String) -> [UiItem] {
        var list = items
        if let then, !sub.isEmpty { list = list.filter { $0.text(at: then.by) == sub } }
        let locale = Locale(identifier: "uk_UA")
        let needle = query.trimmingCharacters(in: .whitespaces).lowercased(with: locale)
        if let search = node.search, !needle.isEmpty {
            list = list.filter { item in search.by.contains { item.text(at: $0).lowercased(with: locale).contains(needle) } }
        }
        if let sort { list = sortRecords(list, by: sort) }
        return list
    }

    /// In the «list» view a card gets the gray tag from `views.tag` (in tabs the tab said it).
    private func withViewTag(_ item: UiItem) -> UiItem {
        guard let path = views?.tag else { return item }
        let label = item.text(at: path)
        guard !label.isEmpty else { return item }
        var next = item
        next.tags = (item.tags ?? []) + [UiTag(label: label, tone: .gray)]
        return next
    }
}

/// Group tabs: a segmented control up to five groups, a select above that. Empty groups are visible and disabled.
private struct GroupPicker: View {
    let groups: [ItemGroups.Group]
    let label: String
    @Binding var selection: String

    var body: some View {
        let options = groups.map { Option($0.value, $0.label, disabled: $0.disabled) }
        if options.count <= 5 {
            Segmented(selection: $selection, options: options).fixedSize()
        } else {
            Select(label, selection: $selection, options: options, style: .menu).fixedSize()
        }
    }
}

/// `itemGroups` and `pickGroup` of the web.
enum ItemGroups {
    struct Group: Hashable {
        var value: String
        var label: String
        var disabled: Bool
    }

    /// In `values` order (empty ones too, disabled), then values met in the records; « · n» with `counts`; «all»
    /// first with the total.
    static func make(_ items: [UiItem], _ groupBy: UiItems.GroupBy) -> [Group] {
        var order = groupBy.values ?? []
        var counts = Dictionary(order.map { ($0, 0) }, uniquingKeysWith: { a, _ in a })
        for item in items {
            let value = item.text(at: groupBy.by)
            if counts[value] == nil { order.append(value) }
            counts[value, default: 0] += 1
        }
        let groups = order.map { value -> Group in
            let count = counts[value] ?? 0
            let name = groupBy.labels?[value] ?? (value.isEmpty ? "—" : value)
            return Group(value: value, label: groupBy.counts == true ? "\(name) · \(count)" : name, disabled: count == 0)
        }
        guard let all = groupBy.all else { return groups }
        return [Group(value: "", label: groupBy.counts == true ? "\(all) · \(items.count)" : all, disabled: false)] + groups
    }

    /// The user's group while it exists and is not empty; otherwise «all», or the first non-empty one.
    static func pick(_ groups: [Group], _ chosen: String, _ groupBy: UiItems.GroupBy?) -> String {
        guard let groupBy else { return "" }
        if groupBy.all != nil && chosen.isEmpty { return "" }
        if groups.contains(where: { $0.value == chosen && !$0.disabled }) { return chosen }
        return groupBy.all != nil ? "" : (groups.first { !$0.disabled } ?? groups.first)?.value ?? ""
    }
}
