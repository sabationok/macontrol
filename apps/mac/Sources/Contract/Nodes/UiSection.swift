import Foundation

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
