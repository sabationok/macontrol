import Foundation

/// Охорона сесій Awake і Sleeper. Сервер дає знімок (`WorkerGuard`): коли скінчиться Awake і за яких умов раніше,
/// коли присипити Mac. Воркер сам стежить за часом (щосекунди), батареєю, нагрівом і кришкою (на кожне читання стану),
/// сам перемикає сон, гасить екран, блокує закриту кришку і звітує подію чи `WorkerNotice`. Сесії, історія, журнал і Telegram лишаються на сервері: він лише записує подію.
/// Усе — на main-черзі.
final class SessionGuard {
    /// Пауза між подією Sleeper і сном: сервер встигає надіслати сповіщення в Telegram (колишній SLEEP_DELAY_MS сервера).
    static let sleepDelay: TimeInterval = 1.5
    /// Sleeper, чий час минув давніше за це, застарілий (Mac був вимкнений, сервер щойно стартував): Mac не присипляємо,
    /// сервер сам закриє сесію як перервану.
    static let staleSleeper: TimeInterval = 60
    /// Скільки ключів завершених частин пам'ятаємо.
    private static let handledLimit = 20

    private let store: GuardStore
    private(set) var snapshot: WorkerGuard?
    private(set) var pending: [GuardEvent]
    private var handled: [String]
    /// Останнє читання стану: з ним порівнюємо наступне (кришку закрили, живлення змінилося…). Перше — лише точка відліку.
    private var last: GuardReading?
    private var dimmer = IdleDisplayDimmer()

    /// Нова подія (лежить і в `pending`, доки сервер не підтвердить).
    var onEvent: (GuardEvent) -> Void = { _ in }
    /// Дію доведено до кінця (для Sleeper — після сну).
    var onSettled: () -> Void = {}
    /// Що воркер зробив чи помітив під час Awake: серверу на журнал і Telegram.
    var onNotice: (WorkerNotice) -> Void = { _ in }

    var isActive: Bool { snapshot?.isActive ?? false }
    var hasAwake: Bool { snapshot?.awake != nil }

    /// Знімок з кешу: свіжий воркер охороняє ще до того, як заговорить сервер.
    init(store: GuardStore) {
        self.store = store
        let cache = store.loadGuard()
        handled = cache.handled
        pending = store.loadEvents()
        snapshot = cache.snapshot.map { Self.withoutStaleSleeper($0, now: Date()) }
    }

    /// Знімок від сервера: його сховище головне, тож кеш замінюється цілком.
    func apply(_ next: WorkerGuard) {
        var next = Self.withoutStaleSleeper(next, now: Date())
        if let awake = next.awake, handled.contains(Self.key(awake)) { next.awake = nil }
        if let sleeper = next.sleeper, handled.contains(Self.key(sleeper)) { next.sleeper = nil }
        snapshot = next
        saveGuard()
        tick()
    }

    func ack(_ id: String) {
        let before = pending.count
        pending.removeAll { $0.id == id }
        if pending.count != before { store.saveEvents(pending) }
    }

    /// Щосекунди: кінець Awake, час Sleeper, гасіння екрана під час Awake.
    func tick(now: Date = Date()) {
        if let awake = snapshot?.awake, let until = IsoDate.parse(awake.until), now >= until { endAwake("timer") }
        if let sleeper = snapshot?.sleeper, let sleepAt = IsoDate.parse(sleeper.sleepAt), now >= sleepAt { endSleeper("asleep") }
        if let awake = snapshot?.awake { dimmer.update(limit: (last?.power.onAC ?? true) ? awake.displayOff?.ac : awake.displayOff?.battery) }
    }

    /// На кожне читання стану: заряд на батареї, нагрів, кришка.
    func observe(_ reading: GuardReading) {
        let previous = last
        last = reading
        let power = reading.power, thermal = reading.thermal
        let batteryLeft = power.onAC ? nil : power.percent
        if let awake = snapshot?.awake {
            if let percent = batteryLeft, let stop = awake.batteryStop, percent <= stop { endAwake("lowBattery") }
            else if Self.reaches(thermal, awake.thermalStop) { endAwake("overheat") }
        }
        if let sleeper = snapshot?.sleeper {
            if let percent = batteryLeft, let early = sleeper.earlyBattery, percent <= early { endSleeper("lowBattery") }
            else if Self.reaches(thermal, sleeper.earlyHeat) { endSleeper("overheat") }
        }
        guard let previous, let awake = snapshot?.awake else { return }
        // Під Awake Mac не засне і сам не заблокується, тож закриту кришку блокуємо самі.
        if reading.lidClosed && !previous.lidClosed && awake.lockOnLidClose != false {
            onNotice(WorkerNotice(kind: "lidLock", reading: reading, ok: LockService.lockAndSleepDisplay()))
        }
    }

    // MARK: дії

    /// Кінець Awake: повернути сон.
    private func endAwake(_ reason: String) {
        guard let snapshot, let awake = snapshot.awake else { return }
        let error = PowerService.setSleepDisabled(false)
        settle(Self.key(awake)) { $0.awake = nil }
        emit(rev: snapshot.rev, session: "awake", reason: reason, error: error)
        onSettled()
    }

    /// Кінець Sleeper: повернути сон, якщо його вимкнено (інакше «заснути» нічого не зробить), звітувати, за паузу заснути.
    private func endSleeper(_ reason: String) {
        guard let snapshot, let sleeper = snapshot.sleeper else { return }
        let error = PowerService.isSleepBlocked() ? PowerService.setSleepDisabled(false) : nil
        settle(Self.key(sleeper)) { $0.sleeper = nil }
        emit(rev: snapshot.rev, session: "sleeper", reason: reason, error: error)
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.sleepDelay) { [weak self] in
            PowerService.sleepNow()
            self?.onSettled()
        }
    }

    /// Прибрати частину зі знімка й запам'ятати її, щоб повтор того самого знімка не спрацював знову.
    private func settle(_ key: String, _ clear: (inout WorkerGuard) -> Void) {
        guard var next = snapshot else { return }
        clear(&next)
        snapshot = next
        handled.append(key)
        if handled.count > Self.handledLimit { handled.removeFirst(handled.count - Self.handledLimit) }
        saveGuard()
    }

    private func emit(rev: Int, session: String, reason: String, error: String?) {
        let event = GuardEvent(
            rev: rev, id: UUID().uuidString.lowercased(), at: IsoDate.string(Date()), session: session, event: "ended",
            reason: reason, battery: PowerService.battery().percent, thermal: PowerService.thermal(), ok: error == nil,
            error: error
        )
        pending.append(event)
        store.saveEvents(pending)
        onEvent(event)
    }

    private func saveGuard() { store.saveGuard(.init(snapshot: snapshot, handled: handled)) }

    // MARK: правила

    private static func key(_ awake: WorkerGuard.Awake) -> String { "awake:\(awake.until)" }
    private static func key(_ sleeper: WorkerGuard.Sleeper) -> String { "sleeper:\(sleeper.sleepAt)" }

    /// `serious` — сильний або критичний нагрів, `critical` — лише критичний, nil — не стежимо.
    private static func reaches(_ thermal: String, _ limit: String?) -> Bool {
        switch limit {
        case "serious": thermal == "serious" || thermal == "critical"
        case "critical": thermal == "critical"
        default: false
        }
    }

    private static func withoutStaleSleeper(_ snapshot: WorkerGuard, now: Date) -> WorkerGuard {
        guard let sleeper = snapshot.sleeper, let sleepAt = IsoDate.parse(sleeper.sleepAt),
              now.timeIntervalSince(sleepAt) > staleSleeper else { return snapshot }
        var fresh = snapshot
        fresh.sleeper = nil
        return fresh
    }
}
