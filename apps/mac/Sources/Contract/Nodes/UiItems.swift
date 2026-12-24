import Foundation

/// Список записів (`type: 'items'`): групи вкладками, пошук, сортування, вигляд «плитки | список».
struct UiItems: Decodable, Hashable {
    /// Порядок: шлях поля (`data.total`, `title`) і напрям.
    struct Sort: Decodable, Hashable {
        var id: String?
        var label: String?
        var by: String
        var order: String?
    }

    /// Групи за значенням поля; `then` — другий рівень усередині вибраної групи.
    final class GroupBy: Decodable, Hashable {
        var by: String
        var labels: [String: String]?
        /// «Усі» першою групою.
        var all: String?
        /// Порядок і повний набір груп (і порожніх).
        var values: [String]?
        /// Число записів біля назви групи.
        var counts: Bool?
        var then: GroupBy?
        /// Перемикач вигляду над групами: `tabs` — групи вкладками, `list` — один список без груп.
        var views: Views?

        struct Views: Decodable, Hashable {
            var tabs: String
            var list: String
            /// Шлях поля, яке у вигляді «список» стає сірим тегом картки.
            var tag: String?
        }

        static func == (a: GroupBy, b: GroupBy) -> Bool {
            a.by == b.by && a.labels == b.labels && a.all == b.all && a.values == b.values && a.counts == b.counts
                && a.then == b.then && a.views == b.views
        }

        func hash(into hasher: inout Hasher) {
            hasher.combine(by)
            hasher.combine(values)
            hasher.combine(all)
        }
    }

    struct Search: Decodable, Hashable {
        var by: [String]
        var placeholder: String?
    }

    /// Що показати, коли даних ще немає (шлях стану порожній), і кнопка «оновити».
    struct Missing: Decodable, Hashable {
        var text: String
        var reload: UiButton?

        private enum Keys: String, CodingKey { case text, reload }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: Keys.self)
            text = try c.decode(String.self, forKey: .text)
            reload = (try? c.decodeIfPresent(UiButton.self, forKey: .reload)) ?? nil
        }
    }

    var id: String
    var items: [UiItem]
    var empty: String?
    var missing: Missing?
    var sort: Sort?
    var sorts: [Sort]?
    var groupBy: GroupBy?
    var search: Search?
    /// Клієнтський прапорець від `renderNodes`: шлях `items` у стані ще порожній.
    var loaded: Bool

    private enum Keys: String, CodingKey { case id, items, empty, missing, sort, sorts, groupBy, search, loaded }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        items = ((try? c.decodeIfPresent([Lossy<UiItem>].self, forKey: .items)) ?? nil)?.compactMap(\.value) ?? []
        empty = try? c.decodeIfPresent(String.self, forKey: .empty)
        missing = (try? c.decodeIfPresent(Missing.self, forKey: .missing)) ?? nil
        sort = (try? c.decodeIfPresent(Sort.self, forKey: .sort)) ?? nil
        sorts = (try? c.decodeIfPresent([Sort].self, forKey: .sorts)) ?? nil
        groupBy = (try? c.decodeIfPresent(GroupBy.self, forKey: .groupBy)) ?? nil
        search = (try? c.decodeIfPresent(Search.self, forKey: .search)) ?? nil
        loaded = (try? c.decodeIfPresent(Bool.self, forKey: .loaded)) ?? nil ?? true
    }
}
