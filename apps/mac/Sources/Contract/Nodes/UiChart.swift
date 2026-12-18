import Foundation

/// Великий таймер: відлік до `until` або `value`, коли відліку немає.
/// Стовпчиковий графік по часу; рендер — BarHistoryChart.
struct UiChart: Decodable, Hashable {
    struct Point: Decodable, Hashable, Equatable {
        var start: Date
        var value: Double
        var series: String?
        /// Стрибок: стовпчик одної серії малюється червоним.
        var mark: Bool?
    }
    enum Unit: String, Decodable { case minute, hour, day, week, month }
    enum Format: String, Decodable { case count, duration, bytes, percent, number }
    /// Пунктир середнього з підписом.
    struct Average: Decodable, Hashable { var value: Double; var label: String }
    /// Метрика графіка за його період: назва і вже відформатоване значення.
    struct Metric: Decodable, Hashable { var label: String; var value: String }
    /// Подія за період (стрибок): рядок під метриками.
    struct Insight: Decodable, Hashable { var id: String; var title: String; var text: String?; var tone: UiTone? }
    /// Період: сегмент над графіком; дані всіх періодів уже у вузлі.
    struct Period: Decodable, Hashable, Identifiable {
        var id: String
        var label: String
        var unit: Unit
        var points: [Point]
        var average: Average?
        var metrics: [Metric]?
        var insights: [Insight]?
        var empty: String?

        private enum Keys: String, CodingKey { case id, label, unit, points, average, metrics, insights, empty }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: Keys.self)
            id = try c.decode(String.self, forKey: .id)
            label = try c.decode(String.self, forKey: .label)
            unit = (try? c.decodeIfPresent(Unit.self, forKey: .unit)) ?? nil ?? .day
            points = ((try? c.decodeIfPresent([Lossy<Point>].self, forKey: .points)) ?? nil)?.compactMap(\.value) ?? []
            average = (try? c.decodeIfPresent(Average.self, forKey: .average)) ?? nil
            metrics = (try? c.decodeIfPresent([Metric].self, forKey: .metrics)) ?? nil
            insights = (try? c.decodeIfPresent([Insight].self, forKey: .insights)) ?? nil
            empty = try? c.decodeIfPresent(String.self, forKey: .empty)
        }
    }

    var id: String
    var title: String
    var unit: Unit
    var points: [Point]
    var tone: UiTone?
    var tones: [String: UiTone]?
    var format: Format?
    var limit: Double?
    var average: Average?
    /// Двосторонній графік: серії з `below` малюються вниз від нуля, решта вгору.
    struct Mirror: Decodable, Hashable { var below: [String] }
    var mirror: Mirror?
    var metrics: [Metric]?
    var insights: [Insight]?
    var periods: [Period]?
    /// Період, вибраний спершу; без нього — перший.
    var period: String?

    private enum Keys: String, CodingKey { case id, title, unit, points, tone, tones, format, limit, average, mirror, metrics, insights, periods, period }

    /// Lenient for the newer fields and for points bound to a state path that is null: a chart never blanks the page.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        unit = (try? c.decodeIfPresent(Unit.self, forKey: .unit)) ?? nil ?? .day
        points = ((try? c.decodeIfPresent([Lossy<Point>].self, forKey: .points)) ?? nil)?.compactMap(\.value) ?? []
        tone = (try? c.decodeIfPresent(UiTone.self, forKey: .tone)) ?? nil
        tones = (try? c.decodeIfPresent([String: UiTone].self, forKey: .tones)) ?? nil
        format = (try? c.decodeIfPresent(Format.self, forKey: .format)) ?? nil
        limit = (try? c.decodeIfPresent(Double.self, forKey: .limit)) ?? nil
        average = (try? c.decodeIfPresent(Average.self, forKey: .average)) ?? nil
        mirror = (try? c.decodeIfPresent(Mirror.self, forKey: .mirror)) ?? nil
        metrics = (try? c.decodeIfPresent([Metric].self, forKey: .metrics)) ?? nil
        insights = (try? c.decodeIfPresent([Insight].self, forKey: .insights)) ?? nil
        periods = ((try? c.decodeIfPresent([Lossy<Period>].self, forKey: .periods)) ?? nil)?.compactMap(\.value)
        period = try? c.decodeIfPresent(String.self, forKey: .period)
    }
}
