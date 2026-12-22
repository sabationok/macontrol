import Foundation

// Дзеркало contracts/src/ui.ts. Сервер шле через server.sock індекс роутів (`UiShell`) і по одній сторінці як
// таблицю рядків (`UiPageLayout`); аппка збирає вузли лише сторінки на екрані (`UiPageLayout.nodes()`), малює їх і
// повертає UiEvent. Жодної логіки модулів тут немає.

/// Вузол сторінки (id — id рядка з сервера). Невідомий тип стає `.unknown`, щоб нова версія агента не ламала старий рендерер.
indirect enum UiNode: Decodable, Identifiable, Hashable {
    case conditional(UiNode, visibleIf: [UiCondition]?, disableIf: [UiCondition]?)
    case section(UiSection)
    case row(UiRow)
    case status(UiStatus)
    case toggle(id: String, label: String, hint: String?, icon: UiIcon?, setting: UiSettingRef, value: Bool, disabled: Bool)
    case select(id: String, label: String, hint: String?, icon: UiIcon?, setting: UiSettingRef, value: String, options: [UiOption], custom: UiSelectCustom?, disabled: Bool)
    case buttons(id: String, buttons: [UiButton])
    case list(UiList)
    case text(id: String, text: String, tone: UiTone?)
    /// `marked`: the tab with a dot (the current power source), from the state; labels never carry status.
    case tabs(id: String, tabs: [UiTab], value: String?, setting: UiSettingRef?, marked: String?)
    case timer(UiTimer)
    case chart(UiChart)
    case item(UiItem)
    case items(UiItems)
    case notice(UiNotice)
    case separator(id: String, word: String?)
    /// `imageUrl`: the code drawn by the QR service (the server builds the address); nil → drawn locally from `value`.
    case qr(id: String, value: String, imageUrl: URL?, expiresAt: Date?)
    case input(UiInput)
    case progress(UiProgress)
    /// JsonViewer: `value` (from `bind.props.value`) or, with `source`, this client's own copy of what the server sent.
    case json(UiJson)
    /// A list with filters on the left, the selected row's `detail` as JSON on the right.
    case masterDetail(UiMasterDetail)
    /// Groups as a segmented control, the group's options as a select, then the option's detail and the hint.
    case picker(UiPicker)
    /// Rows that open their own content in place (a back button returns to the list); the open item is view state.
    case drillList(UiDrillList)
    /// Ring of slices with a centre text and a legend.
    case donut(UiDonut)
    case unknown(id: String)

    var id: String {
        switch self {
        case .toggle(let id, _, _, _, _, _, _), .select(let id, _, _, _, _, _, _, _, _),
             .buttons(let id, _), .text(let id, _, _), .tabs(let id, _, _, _, _), .separator(let id, _), .qr(let id, _, _, _),
             .unknown(let id):
            id
        case .conditional(let node, _, _): node.id
        case .section(let section): section.id
        case .item(let item): item.id
        case .items(let items): items.id
        case .list(let list): list.id
        case .notice(let notice): notice.id
        case .row(let row): row.id
        case .status(let status): status.id
        case .timer(let timer): timer.id
        case .chart(let chart): chart.id
        case .input(let input): input.id
        case .progress(let progress): progress.id
        case .json(let json): json.id
        case .masterDetail(let md): md.id
        case .picker(let picker): picker.id
        case .drillList(let drill): drill.id
        case .donut(let donut): donut.id
        }
    }

    private enum Keys: String, CodingKey {
        case visibleIf, disableIf
        case type, id, title, footer, children, word, expiresAt, imageUrl, label, hint, icon, module, key, value, options, custom, disabled, buttons, items, empty, text, tone, tabs, setting, target, power, marked
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        let id = try c.decode(String.self, forKey: .id)
        let disabled = try c.decodeIfPresent(Bool.self, forKey: .disabled) ?? false
        /// `switch` / `select` nodes carry `module`, `key` and `target` flat.
        func settingRef() throws -> UiSettingRef {
            UiSettingRef(module: try c.decode(String.self, forKey: .module), key: try c.decode(String.self, forKey: .key),
                         target: (try? c.decodeIfPresent(String.self, forKey: .target)).flatMap(UiSettingTarget.init(rawValue:)),
                         power: (try? c.decodeIfPresent(String.self, forKey: .power)).flatMap(UiSettingPower.init(rawValue:)))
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
                           options: try c.decode([UiOption].self, forKey: .options),
                           custom: try c.decodeIfPresent(UiSelectCustom.self, forKey: .custom), disabled: disabled)
        case "buttons":
            self = .buttons(id: id, buttons: try c.decode([UiButton].self, forKey: .buttons))
        case "list":
            self = .list(try UiList(from: decoder))
        case "text":
            self = .text(id: id, text: try c.decode(String.self, forKey: .text),
                         tone: try c.decodeIfPresent(UiTone.self, forKey: .tone))
        case "tabs":
            self = .tabs(id: id, tabs: try c.decode([Lossy<UiTab>].self, forKey: .tabs).compactMap(\.value),
                         value: try c.decodeIfPresent(String.self, forKey: .value),
                         setting: try c.decodeIfPresent(UiSettingRef.self, forKey: .setting),
                         marked: try c.decodeIfPresent(String.self, forKey: .marked))
        case "timer":
            self = .timer(try UiTimer(from: decoder))
        case "chart":
            self = .chart(try UiChart(from: decoder))
        case "item":
            self = .item(try UiItem(from: decoder))
        case "items":
            self = .items(try UiItems(from: decoder))
        case "notice":
            self = .notice(try UiNotice(from: decoder))
        case "separator":
            self = .separator(id: id, word: try c.decodeIfPresent(String.self, forKey: .word))
        case "qr":
            self = .qr(id: id, value: try c.decode(String.self, forKey: .value),
                       imageUrl: (try c.decodeIfPresent(String.self, forKey: .imageUrl)).flatMap(URL.init(string:)),
                       expiresAt: try c.decodeIfPresent(Date.self, forKey: .expiresAt))
        case "input":
            self = .input(try UiInput(from: decoder))
        case "progress":
            self = .progress(try UiProgress(from: decoder))
        case "json":
            self = .json(try UiJson(from: decoder))
        case "masterDetail":
            self = .masterDetail(try UiMasterDetail(from: decoder))
        case "picker":
            self = .picker(try UiPicker(from: decoder))
        case "drillList":
            self = .drillList(try UiDrillList(from: decoder))
        case "donut":
            self = .donut(try UiDonut(from: decoder))
        default:
            self = .unknown(id: id)
        }
        let visible = try? c.decode([UiCondition].self, forKey: .visibleIf)
        let disable = try? c.decode([UiCondition].self, forKey: .disableIf)
        if visible != nil || disable != nil {
            self = .conditional(self, visibleIf: visible, disableIf: disable)
        }
    }

    var content: UiNode {
        if case .conditional(let node, _, _) = self { return node }
        return self
    }
}
