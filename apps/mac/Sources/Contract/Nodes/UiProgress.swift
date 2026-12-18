import Foundation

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
    /// Accordion: the row is the head (chevron at the start), `children` render under it. `expanded` is only the start
    /// value; open or folded after that is the renderer's view state.
    var expand: Expand?

    struct Expand: Decodable, Hashable {
        var expanded: Bool?
        @LossyNodes var children: [UiNode]
    }
}
