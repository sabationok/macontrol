import Foundation

/// `UiPicker`: one option of a group. A status tone this client does not know is gray; unknown fields are ignored.
struct UiPickerOption: Decodable, Hashable {
    struct Status: Hashable {
        var label: String
        var tone: UiTone
    }

    var value: String
    var label: String
    var status: Status?
    var info: String?

    private enum Keys: String, CodingKey { case value, label, status, info }
    private enum StatusKeys: String, CodingKey { case label, tone }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        value = try c.decode(String.self, forKey: .value)
        label = try c.decode(String.self, forKey: .label)
        info = try? c.decodeIfPresent(String.self, forKey: .info)
        if let s = try? c.nestedContainer(keyedBy: StatusKeys.self, forKey: .status), let text = try? s.decode(String.self, forKey: .label) {
            let tone = (try? s.decodeIfPresent(String.self, forKey: .tone)).flatMap { $0 }.flatMap(UiTone.init(rawValue:)) ?? .gray
            status = Status(label: text, tone: tone)
        }
    }
}

struct UiPickerGroup: Decodable, Hashable {
    var value: String
    var label: String
    var options: [UiPickerOption]

    private enum Keys: String, CodingKey { case value, label, options }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        value = try c.decode(String.self, forKey: .value)
        label = try c.decode(String.self, forKey: .label)
        options = ((try? c.decode([Lossy<UiPickerOption>].self, forKey: .options)) ?? []).compactMap(\.value)
    }
}

/// Вузол `picker`: два рівні вибору (група, варіант) — лише стан перегляду, `selected` — з чого почати.
struct UiPicker: Decodable, Hashable {
    struct Selected: Decodable, Hashable {
        var group: String
        var option: String
    }

    var id: String
    var label: String?
    var selected: Selected
    var groups: [UiPickerGroup]
    var hint: String?
    /// Gears by `<group>.<option>`: the chosen option's gear is `actions[key]`; an option with no entry has none.
    var actions: [String: UiMenuItem]?

    private enum Keys: String, CodingKey { case id, label, selected, groups, hint, actions }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        label = try? c.decodeIfPresent(String.self, forKey: .label)
        selected = try c.decode(Selected.self, forKey: .selected)
        groups = try c.decode([Lossy<UiPickerGroup>].self, forKey: .groups).compactMap(\.value)
        hint = try? c.decodeIfPresent(String.self, forKey: .hint)
        actions = try? c.decodeIfPresent([String: UiMenuItem].self, forKey: .actions)
    }
}
