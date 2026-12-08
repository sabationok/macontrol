import Foundation

// Дзеркало contracts/src/ui.ts. Сервер шле через server.sock індекс роутів (`UiShell`) і по одній сторінці як
// таблицю рядків (`UiPageLayout`); аппка збирає вузли лише сторінки на екрані (`UiPageLayout.nodes()`), малює їх і
// повертає UiEvent. Жодної логіки модулів тут немає.

enum UiTone: String, Codable {
    case accent, green, orange, red, gray, indigo, yellow
}

struct UiIcon: Codable, Hashable {
    var symbol: String
    var tone: UiTone
}

/// Значення налаштування або параметра дії: рядок, число або так/ні.
enum UiScalar: Codable, Hashable {
    case string(String)
    case number(Double)
    case bool(Bool)

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if let value = try? container.decode(Bool.self) { self = .bool(value) }
        else if let value = try? container.decode(Double.self) { self = .number(value) }
        else { self = .string(try container.decode(String.self)) }
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .string(let value): try container.encode(value)
        case .number(let value): try container.encode(value)
        case .bool(let value): try container.encode(value)
        }
    }

    var stringValue: String? { if case .string(let value) = self { value } else { nil } }
    var boolValue: Bool? { if case .bool(let value) = self { value } else { nil } }
}

struct UiAction: Codable, Hashable {
    var module: String
    var name: String
    var params: [String: UiScalar]?
}

/// Кнопка: шле `action`, відкриває посилання `href` (`UiLinkButton`) або сторінку `window` окремим вікном.
struct UiButton: Codable, Hashable, Identifiable {
    enum Variant: String, Codable { case filled, plain, destructive }
    var id: String
    var label: String
    var action: UiAction?
    /// Посилання від сервера; аппка відкриває лише `http` / `https` (`link`).
    var href: String?
    /// Вікно зі сторінок індексу (`UiPageInfo.window`): аппка відкриває його і нічого не шле.
    var window: UiWindowRef?
    var variant: Variant?
    var disabled: Bool?
    var confirm: String?

    /// `href` як URL, коли це абсолютна `http(s)` адреса з хостом (як `isLinkHref` контракту), інакше nil.
    var link: URL? {
        guard let href, let url = URL(string: href), let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https", url.host?.isEmpty == false else { return nil }
        return url
    }
}

struct UiOption: Codable, Hashable {
    var value: String
    var label: String
    /// Опцію видно, але вибрати не можна (транспорт, вимкнений у своєму модулі).
    var disabled: Bool?
}

/// Яке значення пише налаштування: `session` — перевизначення лише для сесії модуля, не значення за замовчуванням.
enum UiSettingTarget: String, Codable, Hashable {
    case session
}

/// Лише з `target: .session`: ключ визначення для поточного джерела живлення, сервер сам додає `Battery`.
enum UiSettingPower: String, Codable, Hashable {
    case current
}

struct UiSettingRef: Codable, Hashable {
    var module: String
    var key: String
    /// `UiSettingChange.target`; невідоме значення від новішого сервера — як без нього.
    var target: UiSettingTarget?
    /// `UiSettingChange.power`; невідоме значення — як без нього.
    var power: UiSettingPower?

    init(module: String, key: String, target: UiSettingTarget? = nil, power: UiSettingPower? = nil) {
        self.module = module
        self.key = key
        self.target = target
        self.power = power
    }

    private enum Keys: String, CodingKey { case module, key, target, power }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        module = try c.decode(String.self, forKey: .module)
        key = try c.decode(String.self, forKey: .key)
        target = (try? c.decodeIfPresent(String.self, forKey: .target)).flatMap(UiSettingTarget.init(rawValue:))
        power = (try? c.decodeIfPresent(String.self, forKey: .power)).flatMap(UiSettingPower.init(rawValue:))
    }
}

/// Керувальний елемент праворуч у рядку.
enum UiControl: Decodable, Hashable {
    /// Перемикач: з `setting` пише налаштування, без нього викликає `on` / `off`.
    case toggle(value: Bool, disabled: Bool, setting: UiSettingRef?, on: UiAction?, off: UiAction?)
    /// Вибір: з `setting` пише налаштування, без нього викликає `action` з `value` = вибране.
    case select(value: String, options: [UiOption], disabled: Bool, setting: UiSettingRef?, action: UiAction?, menu: Bool)
    /// Повзунок: відпущений, викликає `action` з `value` = число.
    case slider(value: Double, min: Double, max: Double, step: Double?, disabled: Bool, action: UiAction)
    case button(UiButton)

    private enum Keys: String, CodingKey { case type, value, disabled, setting, on, off, options, button, action, min, max, step, presentation }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        let disabled = try c.decodeIfPresent(Bool.self, forKey: .disabled) ?? false
        switch try c.decode(String.self, forKey: .type) {
        case "switch":
            self = .toggle(
                value: try c.decodeIfPresent(Bool.self, forKey: .value) ?? false, disabled: disabled,
                setting: try c.decodeIfPresent(UiSettingRef.self, forKey: .setting),
                on: try c.decodeIfPresent(UiAction.self, forKey: .on),
                off: try c.decodeIfPresent(UiAction.self, forKey: .off))
        case "select":
            self = .select(
                value: try c.decodeIfPresent(String.self, forKey: .value) ?? "",
                options: try c.decode([UiOption].self, forKey: .options), disabled: disabled,
                setting: try c.decodeIfPresent(UiSettingRef.self, forKey: .setting),
                action: try c.decodeIfPresent(UiAction.self, forKey: .action),
                menu: try c.decodeIfPresent(String.self, forKey: .presentation) == "menu")
        case "slider":
            self = .slider(
                value: try c.decode(Double.self, forKey: .value),
                min: try c.decode(Double.self, forKey: .min), max: try c.decode(Double.self, forKey: .max),
                step: try c.decodeIfPresent(Double.self, forKey: .step), disabled: disabled,
                action: try c.decode(UiAction.self, forKey: .action))
        default:
            self = .button(try c.decode(UiButton.self, forKey: .button))
        }
    }
}

struct UiDot: Codable, Hashable {
    var tone: UiTone
}

struct UiListItem: Codable, Hashable, Identifiable {
    var id: String
    var label: String
    var hint: String?
    var value: String?
    /// Колір крапки й заливки (`UiTone`); невідомий — без крапки.
    var tone: String?
    /// 0…1 — заливка рядка зліва направо.
    var share: Double?
    /// Коротка мітка біля назви.
    var chip: String?
}

/// Вузол сторінки (id — id рядка з сервера). Невідомий тип стає `.unknown`, щоб нова версія агента не ламала старий рендерер.
indirect enum UiNode: Decodable, Identifiable, Hashable {
    case section(UiSection)
    case row(UiRow)
    case status(UiStatus)
    case toggle(id: String, label: String, hint: String?, icon: UiIcon?, setting: UiSettingRef, value: Bool, disabled: Bool)
    case select(id: String, label: String, hint: String?, icon: UiIcon?, setting: UiSettingRef, value: String, options: [UiOption], disabled: Bool)
    case buttons(id: String, buttons: [UiButton])
    case list(id: String, items: [UiListItem], empty: String?)
    case text(id: String, text: String, tone: UiTone?)
    case tabs(id: String, tabs: [UiTab], value: String?, setting: UiSettingRef?)
    case timer(UiTimer)
    case chart(UiChart)
    case item(UiItem)
    case notice(UiNotice)
    case separator(id: String, word: String?)
    case qr(id: String, value: String, expiresAt: Date?)
    case input(UiInput)
    case progress(UiProgress)
    case unknown(id: String)

    var id: String {
        switch self {
        case .toggle(let id, _, _, _, _, _, _), .select(let id, _, _, _, _, _, _, _),
             .buttons(let id, _), .list(let id, _, _), .text(let id, _, _), .tabs(let id, _, _, _), .separator(let id, _), .qr(let id, _, _),
             .unknown(let id):
            id
        case .section(let section): section.id
        case .item(let item): item.id
        case .notice(let notice): notice.id
        case .row(let row): row.id
        case .status(let status): status.id
        case .timer(let timer): timer.id
        case .chart(let chart): chart.id
        case .input(let input): input.id
        case .progress(let progress): progress.id
        }
    }

    private enum Keys: String, CodingKey {
        case type, id, title, footer, children, word, expiresAt, label, hint, icon, module, key, value, options, disabled, buttons, items, empty, text, tone, tabs, setting, target
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        let id = try c.decode(String.self, forKey: .id)
        let disabled = try c.decodeIfPresent(Bool.self, forKey: .disabled) ?? false
        /// `switch` / `select` nodes carry `module`, `key` and `target` flat.
        func settingRef() throws -> UiSettingRef {
            UiSettingRef(module: try c.decode(String.self, forKey: .module), key: try c.decode(String.self, forKey: .key),
                         target: (try? c.decodeIfPresent(String.self, forKey: .target)).flatMap(UiSettingTarget.init(rawValue:)))
        }
        switch try c.decode(String.self, forKey: .type) {
        case "section":
            self = .section(try UiSection(from: decoder))
        case "row":
            self = .row(try UiRow(from: decoder))
        case "status":
            self = .status(try UiStatus(from: decoder))
        case "switch":
            self = .toggle(id: id, label: try c.decode(String.self, forKey: .label),
                           hint: try c.decodeIfPresent(String.self, forKey: .hint),
                           icon: try c.decodeIfPresent(UiIcon.self, forKey: .icon),
                           setting: try settingRef(),
                           value: try c.decodeIfPresent(Bool.self, forKey: .value) ?? false, disabled: disabled)
        case "select":
            self = .select(id: id, label: try c.decode(String.self, forKey: .label),
                           hint: try c.decodeIfPresent(String.self, forKey: .hint),
                           icon: try c.decodeIfPresent(UiIcon.self, forKey: .icon),
                           setting: try settingRef(),
                           value: try c.decodeIfPresent(String.self, forKey: .value) ?? "",
                           options: try c.decode([UiOption].self, forKey: .options), disabled: disabled)
        case "buttons":
            self = .buttons(id: id, buttons: try c.decode([UiButton].self, forKey: .buttons))
        case "list":
            self = .list(id: id, items: try c.decode([UiListItem].self, forKey: .items),
                         empty: try c.decodeIfPresent(String.self, forKey: .empty))
        case "text":
            self = .text(id: id, text: try c.decode(String.self, forKey: .text),
                         tone: try c.decodeIfPresent(UiTone.self, forKey: .tone))
        case "tabs":
            self = .tabs(id: id, tabs: try c.decode([UiTab].self, forKey: .tabs),
                         value: try c.decodeIfPresent(String.self, forKey: .value),
                         setting: try c.decodeIfPresent(UiSettingRef.self, forKey: .setting))
        case "timer":
            self = .timer(try UiTimer(from: decoder))
        case "chart":
            self = .chart(try UiChart(from: decoder))
        case "item":
            self = .item(try UiItem(from: decoder))
        case "notice":
            self = .notice(try UiNotice(from: decoder))
        case "separator":
            self = .separator(id: id, word: try c.decodeIfPresent(String.self, forKey: .word))
        case "qr":
            self = .qr(id: id, value: try c.decode(String.self, forKey: .value),
                       expiresAt: try c.decodeIfPresent(Date.self, forKey: .expiresAt))
        case "input":
            self = .input(try UiInput(from: decoder))
        case "progress":
            self = .progress(try UiProgress(from: decoder))
        default:
            self = .unknown(id: id)
        }
    }
}

/// Вкладка вузла `tabs`: назва і її рядки.
struct UiTab: Decodable, Hashable, Identifiable {
    var id: String
    var label: String
    var children: [UiNode]
}

struct UiRow: Decodable, Hashable {
    var id: String
    var label: String
    var value: String?
    var hint: String?
    var icon: UiIcon?
    var prominent: Bool?
    var dot: UiDot?
    /// Кінець зворотного відліку (ISO). Рендерер сам рахує H:MM:SS щосекунди.
    var countdownTo: Date?
    var control: UiControl?
    var compare: UiCompare?
}

/// Comparison with the previous period of the same size.
struct UiCompare: Decodable, Hashable {
    enum GoodWhen: String, Decodable { case up, down }
    var previous: String
    var deltaPct: Double?
    var goodWhen: GoodWhen?
}

/// Великий таймер: відлік до `until` або `value`, коли відліку немає.
/// Стовпчиковий графік по часу; рендер — BarHistoryChart.
struct UiChart: Decodable, Hashable {
    struct Point: Decodable, Hashable, Equatable {
        var start: Date
        var value: Double
        var series: String?
    }
    enum Unit: String, Decodable { case minute, hour, day, week, month }
    enum Format: String, Decodable { case count, duration, bytes, percent, number }

    var id: String
    var title: String
    var unit: Unit
    var points: [Point]
    var tone: UiTone?
    var tones: [String: UiTone]?
    var format: Format?
    var limit: Double?
}

struct UiTimer: Decodable, Hashable {
    var id: String
    var until: Date?
    var from: Date?
    var value: String
    var caption: String?
    /// With `until`: «<untilCaption> HH:MM» (the end on this Mac's clock) instead of `caption`; `until` may come from state.
    var untilCaption: String?
    var tone: UiTone?
    /// Session on pause: the remaining time, drawn frozen (H:MM:SS) while `until` is null; bound from
    /// `sessions.<module>.remainingSeconds`.
    var remainingSeconds: Double?
    /// No `until` and no pause: what «Старт» would run (`live.<module>.plan`). The renderer draws its length
    /// (H:MM:00) and «<planCaption> HH:MM» on this Mac's clock instead of `value` / `caption`.
    var plan: SessionPlan?
    var planCaption: String?
}

/// What «Старт» would run: a length, or an end on the clock (`{seconds}` / `{clock: "HH:MM"}` on the wire).
enum SessionPlan: Decodable, Hashable {
    case seconds(Double)
    case clock(String)

    private enum Key: String, CodingKey { case seconds, clock }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Key.self)
        if let seconds = try c.decodeIfPresent(Double.self, forKey: .seconds) { self = .seconds(seconds) }
        else { self = .clock(try c.decode(String.self, forKey: .clock)) }
    }

    /// The end from `now`, as `sessionPlanEnd` in the contract: a clock end is the next «HH:MM» at least a minute away.
    func end(from now: Date) -> Date {
        switch self {
        case .seconds(let seconds):
            return now.addingTimeInterval(seconds)
        case .clock(let clock):
            let parts = clock.split(separator: ":").compactMap { Int($0) }
            guard parts.count == 2,
                  var end = Calendar.current.date(bySettingHour: parts[0], minute: parts[1], second: 0, of: now) else { return now }
            if end.timeIntervalSince(now) < 60 { end = Calendar.current.date(byAdding: .day, value: 1, to: end) ?? end }
            return end
        }
    }
}

/// Поле налаштування в рядку: текст або число. Значення бере зі стейту (`module` / `key`), шле `setting` на Enter / blur.
struct UiInput: Decodable, Hashable {
    enum Kind: String, Decodable { case text, number }
    var id: String
    var label: String
    var hint: String?
    var icon: UiIcon?
    var module: String
    var key: String
    var kind: Kind
    /// Зі стейту: рядок або число; клієнт показує текстом.
    var value: UiScalar?
    var placeholder: String?
    var min: Double?
    var max: Double?
    var step: Double?
    var unit: String?
    var disabled: Bool?

    var setting: UiSettingRef { UiSettingRef(module: module, key: key, target: nil) }

    private enum Keys: String, CodingKey { case id, label, hint, icon, module, key, kind, value, placeholder, min, max, step, unit, disabled }

    /// Lenient where a newer server or an odd state could differ: an unknown `kind` is drawn as text, a value that is
    /// not a scalar as empty, so one node never blanks the page.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        label = try c.decode(String.self, forKey: .label)
        hint = try c.decodeIfPresent(String.self, forKey: .hint)
        icon = try c.decodeIfPresent(UiIcon.self, forKey: .icon)
        module = try c.decode(String.self, forKey: .module)
        key = try c.decode(String.self, forKey: .key)
        kind = (try? c.decodeIfPresent(String.self, forKey: .kind)).flatMap(Kind.init(rawValue:)) ?? .text
        value = (try? c.decodeIfPresent(UiScalar.self, forKey: .value)) ?? nil
        placeholder = try c.decodeIfPresent(String.self, forKey: .placeholder)
        min = try c.decodeIfPresent(Double.self, forKey: .min)
        max = try c.decodeIfPresent(Double.self, forKey: .max)
        step = try c.decodeIfPresent(Double.self, forKey: .step)
        unit = try c.decodeIfPresent(String.self, forKey: .unit)
        disabled = try c.decodeIfPresent(Bool.self, forKey: .disabled)
    }
}

/// Смуга заповнення «використано з ліміту»; `warnAt` / `alertAt` — частки, з яких колір жовтий / червоний.
struct UiProgress: Decodable, Hashable {
    var id: String
    var label: String
    var hint: String?
    var icon: UiIcon?
    var value: Double
    var max: Double
    var valueLabel: String?
    var tone: UiTone?
    var warnAt: Double?
    var alertAt: Double?
}

struct UiStatus: Decodable, Hashable {
    var id: String
    var label: String
    var hint: String?
    var icon: UiIcon?
    var tone: UiTone
    var value: String?
    var countdownTo: Date?
}

/// Сторінка в індексі роутів: без вузлів, вони приходять окремо (`layout.get` → `UiPageLayout`).
struct UiPageInfo: Decodable, Hashable, Identifiable {
    enum Group: String, Decodable { case modules, system }
    /// `UiScope`: who may see and use the page. `local` — the web shows it only on the local network.
    enum Scope: String, Decodable { case all, local, mac }
    var id: String
    var module: String
    var title: String
    var icon: UiIcon
    var group: Group
    var scope: Scope?
    /// Вікно, якому належить сторінка: у бічному меню її немає, навігацію вікна аппка будує з індексу.
    var window: String?
    /// Батьківська сторінка: у навігації вікна, а для системної сторінки без вікна — у меню (дочірня — вкладка батька).
    var parent: String?
    /// Назва сторінки як вкладки свого рівня, коли інша, ніж `title` («Налаштування» → «Загальні»).
    var tab: String?
    var status: UiStatusBadge?
    var muted: Bool?
}

/// `UiWindowButton.window`: id вікна і його заголовок.
struct UiWindowRef: Codable, Hashable {
    var id: String
    var title: String
}

struct UiModuleInfo: Decodable, Hashable, Identifiable {
    var id: String
    var title: String
    var icon: UiIcon
    /// Системні дозволи, які модуль просить (`MacPermission`). Невідомі Mac-аппці імена він ігнорує.
    var permissions: [String]?
    /// Модуль вимкнений: пункт меню сірий, не розгортається і не відкривається. Текст — чому.
    var disabled: String?
    /// Модуль-провайдер, під яким сторінки цього модуля стоять у меню (Групи → Telegram).
    var parent: String?
}

/// Індекс роутів: меню, крихти, заголовки. `rev` міняється разом зі змістом.
struct UiShell: Decodable, Hashable {
    /// Чи Mac онлайн і його назва — у стейті (`system.online`, `system.host`).
    struct App: Decodable, Hashable {
        var title: String
    }
    var rev: String
    var modules: [UiModuleInfo]
    var app: App
    var pages: [UiPageInfo]
}

/// Сторінка на дроті: рядки за `id` з `children` і `parentId`, `rev` — хеш змісту. `node` рядка тримаємо сирим JSON,
/// поки сторінку не треба малювати.
struct UiPageLayout: Decodable, Hashable {
    struct Row: Decodable, Hashable {
        var id: String
        var parentId: String?
        var children: [String]
        var node: JSONValue
    }
    var id: String
    var rev: String
    var root: String
    var nodes: [String: Row]

    /// Вузли рендерера для цієї сторінки: рядки складаються у вкладені вузли з `id` рядка, рядок `tab` стає
    /// вкладкою свого `tabs`. Рядок, якого немає в таблиці, пропускається. Не на головному потоці — дати й графіки
    /// розбираються тут.
    ///
    /// `state` — the app's AppState copy (`AppStateJSON`): a row whose `show` fails is not built, a section whose
    /// children are all hidden by `show` neither; `bind` puts state values into the props; a section's `locked` is
    /// dropped unless its `when` matches. nil — rows as they came, nothing locked.
    func renderNodes(state: JSONValue? = nil) throws -> [UiNode] {
        func shown(_ id: String) -> Bool {
            guard let row = nodes[id], case .object(let props) = row.node else { return true }
            return AppStateJSON.isShown(state, props["show"])
        }
        func build(_ id: String) -> JSONValue? {
            guard let row = nodes[id], case .object(let raw) = row.node, case .string(let type)? = raw["type"],
                  AppStateJSON.isShown(state, raw["show"]) else { return nil }
            var props = AppStateJSON.resolve(raw, state)
            switch type {
            case "page", "tab":
                return nil
            case "section":
                let present = row.children.filter { nodes[$0] != nil }
                if !present.isEmpty, !present.contains(where: shown) { return nil }
                // `locked` stays only while its `when` matches the state, so a decoded `locked` means "locked now".
                if case .object(let locked)? = props["locked"], !AppStateJSON.isLocked(state, locked["when"]) {
                    props["locked"] = nil
                }
                props["children"] = .array(row.children.compactMap(build))
            case "tabs":
                props["tabs"] = .array(row.children.compactMap { tabId -> JSONValue? in
                    guard let tab = nodes[tabId], case .object(let raw) = tab.node, raw["type"] == .string("tab") else { return nil }
                    let t = AppStateJSON.resolve(raw, state)
                    return .object(["id": t["value"] ?? .string(tabId), "label": t["label"] ?? .string(""),
                                    "children": .array(tab.children.compactMap(build))])
                })
            default:
                break
            }
            props["id"] = .string(row.id)
            return .object(props)
        }
        let list = JSONValue.array((nodes[root]?.children ?? []).compactMap(build))
        return try UiLayoutDecoder.decoder.decode([UiNode].self, from: JSONEncoder().encode(list))
    }
}

/// Сторінка, готова до показу: `rev` з сервера і її вузли.
struct UiPageContent: Hashable {
    var id: String
    var rev: String
    var nodes: [UiNode]
}

/// Будь-яке JSON-значення: `node` рядка до збирання сторінки.
enum JSONValue: Codable, Hashable {
    case null
    case bool(Bool)
    case number(Double)
    case string(String)
    case array([JSONValue])
    case object([String: JSONValue])

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let value = try? c.decode(Bool.self) { self = .bool(value) }
        else if let value = try? c.decode(Double.self) { self = .number(value) }
        else if let value = try? c.decode(String.self) { self = .string(value) }
        else if let value = try? c.decode([JSONValue].self) { self = .array(value) }
        else { self = .object(try c.decode([String: JSONValue].self)) }
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .null: try c.encodeNil()
        case .bool(let value): try c.encode(value)
        case .number(let value): try c.encode(value)
        case .string(let value): try c.encode(value)
        case .array(let value): try c.encode(value)
        case .object(let value): try c.encode(value)
        }
    }
}

/// Що рендерер повертає агенту.
enum UiEvent: Encodable {
    case action(UiAction)
    /// `UiSettingChange`; `target: .session` — an override for the module's session, not the default.
    case setting(module: String, key: String, value: UiScalar, target: UiSettingTarget? = nil, power: UiSettingPower? = nil)

    /// The change for a setting reference: its module, key and target.
    static func setting(_ ref: UiSettingRef, _ value: UiScalar) -> UiEvent {
        .setting(module: ref.module, key: ref.key, value: value, target: ref.target, power: ref.power)
    }

    private enum Keys: String, CodingKey { case type, action, change }
    private struct Change: Encodable { let module: String; let key: String; let value: UiScalar; let target: UiSettingTarget?; let power: UiSettingPower? }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        switch self {
        case .action(let action):
            try c.encode("action", forKey: .type)
            try c.encode(action, forKey: .action)
        case .setting(let module, let key, let value, let target, let power):
            try c.encode("setting", forKey: .type)
            try c.encode(Change(module: module, key: key, value: value, target: target, power: power), forKey: .change)
        }
    }
}

enum UiLayoutDecoder {
    /// ISO-дати з мілісекундами, як їх пише JavaScript.
    static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        let withFraction = ISO8601DateFormatter()
        withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let plain = ISO8601DateFormatter()
        decoder.dateDecodingStrategy = .custom { decoder in
            let text = try decoder.singleValueContainer().decode(String.self)
            if let date = fastISO(text) ?? withFraction.date(from: text) ?? plain.date(from: text) { return date }
            throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "bad date \(text)"))
        }
        return decoder
    }()

    /// JavaScript's `toISOString()` form, `YYYY-MM-DDTHH:MM:SS[.fff]Z`, parsed by hand. `ISO8601DateFormatter` goes
    /// through ICU and reloads its locale symbols on every call: ~95 µs a date, ~200 ms for the 2 000 chart points
    /// of one page. Anything else (an offset, no `Z`) returns nil and falls back to the formatters.
    static func fastISO(_ text: String) -> Date? {
        var utf8 = text.utf8
        return utf8.withContiguousStorageIfAvailable { u -> Date? in
            let count = u.count
            guard count >= 20, u[4] == 0x2D, u[7] == 0x2D, u[10] == 0x54, u[13] == 0x3A, u[16] == 0x3A,
                  u[count - 1] == 0x5A else { return nil }
            func number(_ from: Int, _ to: Int) -> Int? {
                var value = 0
                for i in from..<to {
                    let digit = Int(u[i]) - 0x30
                    guard digit >= 0 && digit <= 9 else { return nil }
                    value = value * 10 + digit
                }
                return value
            }
            guard var year = number(0, 4), let month = number(5, 7), let day = number(8, 10),
                  let hour = number(11, 13), let minute = number(14, 16), let second = number(17, 19),
                  (1...12).contains(month), (1...31).contains(day), hour < 24, minute < 60, second < 61 else { return nil }
            var fraction = 0.0
            if count > 20 {
                guard u[19] == 0x2E, count > 21, let f = number(20, count - 1) else { return nil }
                fraction = Double(f) / pow(10, Double(count - 21))
            }
            // Days from the civil date (H. Hinnant's algorithm), proleptic Gregorian, UTC.
            year -= month <= 2 ? 1 : 0
            let era = (year >= 0 ? year : year - 399) / 400
            let yoe = year - era * 400
            let doy = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1
            let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
            let days = era * 146_097 + doe - 719_468
            let seconds = Double(days * 86_400 + hour * 3_600 + minute * 60 + second) + fraction
            return Date(timeIntervalSince1970: seconds)
        } ?? nil
    }
}
