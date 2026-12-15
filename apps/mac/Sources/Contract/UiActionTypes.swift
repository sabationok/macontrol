import Foundation

// Дзеркало нових вузлів contracts/src/ui.ts: дії з меню, картка елемента, сповіщення.
// Усі нові поля необов'язкові, щоб старіший агент не ламав декодування.

/// Колір дії: default — сіра, accent — синя, warn — помаранчева, danger — червона.
/// Невідоме значення стає `default`, а не помилкою всього дерева.
enum UiActionVariant: String, Decodable, Hashable {
    case `default`, accent, warn, danger

    init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = UiActionVariant(rawValue: raw) ?? .default
    }
}

/// Підтвердження перед дією.
struct UiConfirm: Decodable, Hashable {
    var title: String
    var text: String
    var ok: String
}

/// Поле форми дії; значення йде в `action.params[name]`.
struct UiFormField: Decodable, Hashable, Identifiable {
    var name: String
    var label: String
    /// text | password | url | number | select; невідомий вид малюється як text.
    var kind: String
    var value: String?
    var placeholder: String?
    var hint: String?
    var required: Bool?
    var minLength: Int?
    /// Ім'я поля, з яким значення має збігтися («Повторіть пароль»).
    var sameAs: String?
    var options: [UiOption]?
    /// Лише для `number`: межі, крок і одиниця праворуч від поля.
    var min: Double?
    var max: Double?
    var step: Double?
    var unit: String?
    /// Заголовок секції форми: поля з однаковим `section` ідуть підряд під одним заголовком.
    var section: String?
    /// `UiShow` над контекстом виклику (`ctx.<поле>` = `action.params`); не збігається — поле приховане і не йде далі.
    var show: JSONValue?
    /// Пояснення під полем.
    var note: String?
    /// `duration`: одиниці, межі (хв) і підпис «вимкнено» (значення '0').
    var duration: UiDurationSpec?
    /// Текст помилки `duration` поза межами («до 90 днів»); стоячою приміткою не показується.
    var limitLabel: String?
    /// `action`: рядок форми з кнопкою, яка шле свою дію одразу.
    var action: UiMenuItem?

    var id: String { name }
}

/// Поле тривалості. Невідома одиниця від новішого сервера пропускається.
struct UiDurationSpec: Decodable, Hashable {
    enum Unit: String, Hashable { case min, hour, day }
    var units: [Unit]
    var minMinutes: Double
    var maxMinutes: Double
    var off: String?

    private enum Keys: String, CodingKey { case units, minMinutes, maxMinutes, off }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        units = ((try? c.decode([String].self, forKey: .units)) ?? []).compactMap(Unit.init(rawValue:))
        minMinutes = (try? c.decode(Double.self, forKey: .minMinutes)) ?? 1
        maxMinutes = (try? c.decode(Double.self, forKey: .maxMinutes)) ?? Double.greatestFiniteMagnitude
        off = try? c.decodeIfPresent(String.self, forKey: .off)
    }
}

/// Форма дії: одне поле — інлайн у картці, два і більше — аркуш (sheet).
struct UiForm: Decodable, Hashable {
    var title: String?
    var fields: [UiFormField]
    var submit: String?
    /// Під заголовком дрібно (адреса точки входу).
    var subtitle: String?
    /// Шлях у AppState, звідки сервер/клієнт бере `subtitle` (`AppStateJSON` розв'язує його в пропах).
    var subtitleBind: String?
    /// Синій значок біля заголовка («нове»).
    var badge: String?
}

/// Пункт дії. Сервер віддає вже розв'язаний за станом список: клієнт нічого не перевіряє.
struct UiMenuItem: Decodable, Hashable, Identifiable {
    var id: String
    var label: String
    var icon: UiIcon?
    var variant: UiActionVariant
    var action: UiAction
    var confirm: UiConfirm?
    var form: UiForm?
    /// Захист власника: `"touchId"` — Touch ID перед формою (`RunAction`). Nil — звичайна дія.
    var auth: String?
    /// На Mac пункт зі scope mac активний; поле потрібне лише web.
    var scope: String?
    var hint: String?
    var disabled: Bool?
}

/// Мітка-чип без дії.
struct UiTag: Decodable, Hashable {
    var label: String
    var tone: UiTone?
}

/// Стан словом з крапкою: «● Активна».
struct UiStatusBadge: Decodable, Hashable {
    var label: String
    var tone: UiTone
}

/// Картка елемента: заголовок (назва; праворуч статус, керування, дії), теги, значення для копіювання, коментар.
struct UiItem: Decodable, Hashable {
    struct Copy: Decodable, Hashable {
        var value: String
        var label: String?
    }

    var id: String
    var title: String
    var icon: UiIcon?
    var status: UiStatusBadge?
    var tags: [UiTag]?
    var copy: Copy?
    var comment: String?
    var meter: UiItemMeter?
    var control: UiControl?
    var actions: [UiMenuItem]?
    /// Сирі значення запису для груп, пошуку й сортування; не малюються.
    var data: [String: JSONValue]?
    /// Сторінка, яку відкриває картка (`UiPage.detail`).
    var open: String?
    /// Іконки-кнопки в заголовку: посилання або дія.
    var tools: [UiItemTool]?
    /// Шестірня після `tools`: пункт дії з формою / auth (контекст — у `action.params`).
    var gear: UiMenuItem?

    private enum CodingKeys: String, CodingKey {
        case id, title, icon, status, tags, copy, comment, meter, control, actions, data, open, tools, gear
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        icon = try c.decodeIfPresent(UiIcon.self, forKey: .icon)
        status = try c.decodeIfPresent(UiStatusBadge.self, forKey: .status)
        tags = try c.decodeIfPresent([UiTag].self, forKey: .tags)
        copy = try c.decodeIfPresent(Copy.self, forKey: .copy)
        comment = try c.decodeIfPresent(String.self, forKey: .comment)
        meter = try? c.decodeIfPresent(UiItemMeter.self, forKey: .meter)
        control = try c.decodeIfPresent(UiControl.self, forKey: .control)
        actions = try c.decodeIfPresent([UiMenuItem].self, forKey: .actions)
        data = try c.decodeIfPresent([String: JSONValue].self, forKey: .data)
        open = try c.decodeIfPresent(String.self, forKey: .open)
        tools = try c.decodeIfPresent([UiItemTool].self, forKey: .tools)
        gear = try c.decodeIfPresent(UiMenuItem.self, forKey: .gear)
    }
}

struct UiItemMeter: Decodable, Hashable {
    var value: Double
    var max: Double
    var label: String?
    var warnAt: Double?
    var alertAt: Double?
}

/// Іконка-посилання рядка: `href` відкривається в браузері, на сервер нічого не йде.
struct UiItemTool: Decodable, Hashable, Identifiable {
    var id: String
    var label: String
    var icon: UiIcon
    var href: String?

    /// `href` як `http(s)` URL з хостом, інакше nil.
    var link: URL? {
        guard let href, let url = URL(string: href), let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https", url.host?.isEmpty == false else { return nil }
        return url
    }
}

extension UiItem: UiRecordFields {
    func field(_ name: String) -> JSONValue? {
        switch name {
        case "id": .string(id)
        case "title", "label": .string(title)
        case "comment": comment.map(JSONValue.string)
        case "open": open.map(JSONValue.string)
        case "copy": copy.map { .string($0.value) }
        default: nil
        }
    }
}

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

/// Сповіщення в сторінці. Чи показувати — вирішує сервер; хрестик лише шле `dismiss`.
struct UiNotice: Decodable, Hashable {
    /// A variant this client does not know is `info`.
    enum Variant: String, Decodable {
        case info, warn, error
        init(from decoder: Decoder) throws {
            let raw = try decoder.singleValueContainer().decode(String.self)
            self = Variant(rawValue: raw) ?? .info
        }
    }

    var id: String
    var variant: Variant
    var icon: UiIcon?
    var title: String?
    var text: String
    /// У `Form` прилипання не працює: на Mac сповіщення завжди в потоці.
    var sticky: String?
    var dismiss: UiAction?
    /// One-time notice id with a version (`proximity.bluetooth@1`): once `notices.dismissed.<once>` is true in the
    /// state, `renderNodes` drops the notice.
    var once: String?
}

/// Секція: заголовок, підпис, стан і дії в шапці, рядки.
struct UiSection: Decodable, Hashable {
    var id: String
    var title: String?
    var footer: String?
    /// `summary`: rows render as tiles; a client that does not know the kind draws rows.
    var kind: String?
    var status: UiStatusBadge?
    var actions: [UiMenuItem]?
    /// Accordion: the head with the title and a chevron, the content folds. `expanded` — how it starts; after that
    /// open or closed is the renderer's state.
    var collapsible: Collapsible?
    /// Content visible but not changeable. `UiPageLayout.renderNodes` keeps it only while `when` matches the state,
    /// so here it means "locked now"; `hint` — why and what to do.
    var locked: Locked?
    /// Секція — шапка з кнопкою `open`, вміст відкривається діалогом.
    var modal: Modal?
    /// Мітка в шапці модалки поруч із назвою («Від акумулятора»), зі стейту через `bind`.
    var badge: UiStatusBadge?
    @LossyNodes var children: [UiNode]

    struct Modal: Decodable, Hashable {
        var open: String
    }

    struct Collapsible: Decodable, Hashable {
        var expanded: Bool?
    }

    struct Locked: Decodable, Hashable {
        /// `UiShow`, evaluated against AppState like `show`.
        var when: JSONValue?
        var hint: String
    }
}

extension UiAction {
    /// Та сама дія зі значеннями полів форми в params.
    func with(fields: [String: String]) -> UiAction {
        var copy = self
        copy.params = (params ?? [:]).merging(fields.mapValues { UiScalar.string($0) }) { _, new in new }
        return copy
    }
}
