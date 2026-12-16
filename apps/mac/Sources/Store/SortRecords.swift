import Foundation

/// `sortItems` вебу: за шляхом `by`, `desc` — навпаки; без значення — у кінці; числа — як числа, решта — за
/// абеткою (uk).
func sortRecords<T: UiRecordFields>(_ items: [T], by sort: UiItems.Sort) -> [T] {
    let desc = sort.order == "desc"
    let locale = Locale(identifier: "uk_UA")
    return items.enumerated().sorted { a, b in
        let x = a.element.value(at: sort.by), y = b.element.value(at: sort.by)
        let order: ComparisonResult
        switch (x, y) {
        case (nil, nil): order = .orderedSame
        case (nil, _): return false
        case (_, nil): return true
        case (.number(let l)?, .number(let r)?): order = l < r ? .orderedAscending : l > r ? .orderedDescending : .orderedSame
        default:
            order = a.element.text(at: sort.by).compare(b.element.text(at: sort.by), locale: locale)
        }
        if order == .orderedSame { return a.offset < b.offset }
        return desc ? order == .orderedDescending : order == .orderedAscending
    }.map(\.element)
}
