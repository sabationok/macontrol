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
