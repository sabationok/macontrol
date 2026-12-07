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
    /// Після невдалої спроби знову вимкнути сон наступна — не раніше за це.
    static let reblockRetry: TimeInterval = 60
    /// Скільки ключів завершених частин пам'ятаємо.
    private static let handledLimit = 20

    private let store: GuardStore
    private(set) var snapshot: WorkerGuard?
    private(set) var pending: [GuardEvent]
    private var handled: [String]
    /// Останнє читання стану: з ним порівнюємо наступне (кришку закрили, живлення змінилося…). Перше — лише точка відліку.
    private var last: GuardReading?
    private var dimmer = IdleDisplayDimmer()
    /// Фокус «Сон» увімкнув воркер (закрита кришка під Awake). Лежить у кеші: новий воркер теж його вимкне.
    private var focusByAwake: Bool
    /// Про низький заряд уже попередили: до заряджання чи нової сесії Awake.
    private var batteryWarned = false
    /// Сон не вдалося вимкнути знову: до цього часу не пробуємо.
    private var reblockRetryAt: Date?
    /// Скорочення йдуть по одному і не тримають main-чергу.
    private let shortcuts = DispatchQueue(label: "mc-worker.shortcuts")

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
        focusByAwake = cache.focusByAwake ?? false
        pending = store.loadEvents()
        snapshot = cache.snapshot.map { Self.withoutStaleSleeper($0, now: Date()) }
    }

    /// Знімок від сервера: його сховище головне, тож кеш замінюється цілком.
    func apply(_ next: WorkerGuard) {
        var next = Self.withoutStaleSleeper(next, now: Date())
        if let awake = next.awake, handled.contains(Self.key(awake)) { next.awake = nil }
        if let sleeper = next.sleeper, handled.contains(Self.key(sleeper)) { next.sleeper = nil }
        let had = snapshot?.awake
        snapshot = next
        if let had, next.awake == nil { awakeEnded(had) }
        // Нова сесія, а не перезапуск: скорочення старту (кеш теж рахується, тож новий воркер його не повторює).
        if had == nil, let awake = next.awake {
            batteryWarned = false
            reblockRetryAt = nil
            runShortcut(awake.shortcuts?.start)
        }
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

    /// На кожне читання стану: заряд на батареї, нагрів, кришка. Ранні кінці — першими: закритий Awake вже ні про що
    /// не попереджає.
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
        guard let awake = snapshot?.awake else { return }
        keepSleepBlocked(reading, awake: awake)
        guard let previous else { return }
        warn(reading, previous: previous, awake: awake)
        guard reading.lidClosed != previous.lidClosed else { return }
        guard reading.lidClosed else { return focusOff(awake) }
        // Під Awake Mac не засне і сам не заблокується, тож закриту кришку блокуємо самі.
        if awake.lockOnLidClose != false {
            onNotice(WorkerNotice(kind: "lidLock", reading: reading, ok: LockService.lockAndSleepDisplay()))
        }
        focusOn(awake)
    }

    /// Поки Awake триває, сон вимкнено: хтось повернув його (`pmset`, інший застосунок, старий знімок) — вимикаємо знову.
    /// Сервер дізнається з `notice` sleepBlock; невдача закриває сесію на сервері.
    private func keepSleepBlocked(_ reading: GuardReading, awake: WorkerGuard.Awake, now: Date = Date()) {
        guard !reading.sleepBlocked, let until = IsoDate.parse(awake.until), now < until else { return }
        if let retryAt = reblockRetryAt, now < retryAt { return }
        let error = PowerService.setSleepDisabled(true)
        reblockRetryAt = error == nil ? nil : now.addingTimeInterval(Self.reblockRetry)
        var after = reading
        after.sleepBlocked = error == nil
        last = after
        onNotice(WorkerNotice(kind: "sleepBlock", reading: after, ok: error == nil, error: error))
    }

    /// Попередження під Awake: зміна живлення, низький заряд, зміна нагріву. Сервер лише шле їх у журнал і Telegram.
    private func warn(_ reading: GuardReading, previous: GuardReading, awake: WorkerGuard.Awake) {
        if reading.source != previous.source && reading.source != "unknown" && previous.source != "unknown" {
            onNotice(WorkerNotice(kind: "power", reading: reading))
        }
        if reading.power.onAC || reading.power.percent == nil {
            batteryWarned = false
        } else if let percent = reading.power.percent, let warnAt = awake.batteryWarn, percent <= warnAt, !batteryWarned,
                  percent > (awake.batteryStop ?? -1) {
            batteryWarned = true
            onNotice(WorkerNotice(kind: "batteryLow", reading: reading))
        }
        // Критичний нагрів закриває Awake подією охорони (thermalStop), окреме попередження зайве.
        if reading.thermal != previous.thermal && reading.thermal != "critical" {
            onNotice(WorkerNotice(kind: "thermal", reading: reading))
        }
    }

    // MARK: аварійна зупинка

    /// Що зробила аварійна зупинка: які сесії закрито і чи сон знову ввімкнено (nil — так, інакше текст помилки).
    struct StopOutcome {
        var ended: [String] = []
        var sleepError: String?
    }

    /// `mc-worker stop`: закрити Awake і Sleeper зараз (без сну за Sleeper), повернути сон, вимкнути фокус і запустити
    /// скорочення кінця, події — серверу з причиною `emergencyStop`. Кеш знімка стирається цілком, а ключі частин
    /// лишаються в `handled`: ні сирота, ні новий воркер, ні повтор того самого знімка сесію не відновлять.
    /// Сон повертається й без сесії, якщо його хтось вимкнув: аварійна зупинка ніколи не лишає Mac без сну.
    func emergencyStop(by caller: String?) -> StopOutcome {
        var outcome = StopOutcome()
        let rev = snapshot?.rev ?? 0
        if let awake = snapshot?.awake {
            outcome.sleepError = PowerService.setSleepDisabled(false)
            awakeEnded(awake)
            remember(Self.key(awake))
            emit(rev: rev, session: "awake", reason: "emergencyStop", error: outcome.sleepError, by: caller)
            outcome.ended.append("awake")
        }
        if let sleeper = snapshot?.sleeper {
            remember(Self.key(sleeper))
            emit(rev: rev, session: "sleeper", reason: "emergencyStop", error: nil, by: caller)
            outcome.ended.append("sleeper")
        }
        snapshot = nil
        saveGuard()
        if outcome.sleepError == nil, PowerService.isSleepBlocked() {
            outcome.sleepError = PowerService.setSleepDisabled(false)
        }
        return outcome
    }

    /// Після вже поставлених скорочень (фокус, кінець Awake), але не довше за `limit`: скорочення може зависнути.
    func whenShortcutsDone(limit: TimeInterval, _ block: @escaping () -> Void) {
        var called = false
        let once = { if !called { called = true; block() } }
        afterShortcuts(once)
        DispatchQueue.main.asyncAfter(deadline: .now() + limit, execute: once)
    }

    // MARK: дії

    /// Кінець Awake: повернути сон.
    private func endAwake(_ reason: String) {
        guard let snapshot, let awake = snapshot.awake else { return }
        let error = PowerService.setSleepDisabled(false)
        awakeEnded(awake)
        settle(Self.key(awake)) { $0.awake = nil }
        emit(rev: snapshot.rev, session: "awake", reason: reason, error: error)
        afterShortcuts { [weak self] in self?.onSettled() }
    }

    /// Awake скінчився (сам чи сервер прибрав його зі знімка): вимкнути фокус, якщо його ввімкнув воркер, і скорочення
    /// кінця. Єдине місце, куди сходяться всі кінці Awake.
    private func awakeEnded(_ awake: WorkerGuard.Awake) {
        focusOff(awake)
        runShortcut(awake.shortcuts?.stop)
    }

    /// Закрита кришка під Awake вмикає фокус «Сон» (сповіщення мовчать). Прапорець ставимо одразу, щоб відкрита
    /// кришка встигла поставити вимкнення в ту саму чергу; збій його знімає.
    private func focusOn(_ awake: WorkerGuard.Awake) {
        guard !focusByAwake, let name = awake.shortcuts?.focusOn else { return }
        setFocusByAwake(true)
        runShortcut(name) { [weak self] ok in if !ok { self?.setFocusByAwake(false) } }
    }

    private func focusOff(_ awake: WorkerGuard.Awake) {
        guard focusByAwake else { return }
        setFocusByAwake(false)
        runShortcut(awake.shortcuts?.focusOff)
    }

    private func setFocusByAwake(_ value: Bool) {
        focusByAwake = value
        saveGuard()
    }

    /// Нема скорочення чи збій — лише `notice` серверу, сесія не зупиняється.
    private func runShortcut(_ name: String?, then done: ((Bool) -> Void)? = nil) {
        guard let name, !name.isEmpty else { return }
        shortcuts.async { [weak self] in
            let error = ShortcutService.run(name)
            DispatchQueue.main.async {
                guard let self else { return }
                done?(error == nil)
                if let error {
                    self.onNotice(WorkerNotice(kind: "shortcut", reading: self.last ?? .read(), ok: false, error: error, name: name))
                }
            }
        }
    }

    /// Після вже поставлених скорочень (черга послідовна), на main.
    private func afterShortcuts(_ block: @escaping () -> Void) {
        shortcuts.async { DispatchQueue.main.async(execute: block) }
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
        remember(key)
        saveGuard()
    }

    private func remember(_ key: String) {
        handled.append(key)
        if handled.count > Self.handledLimit { handled.removeFirst(handled.count - Self.handledLimit) }
    }

    private func emit(rev: Int, session: String, reason: String, error: String?, by: String? = nil) {
        let event = GuardEvent(
            rev: rev, id: UUID().uuidString.lowercased(), at: IsoDate.string(Date()), session: session, event: "ended",
            reason: reason, battery: PowerService.battery().percent, thermal: PowerService.thermal(), ok: error == nil,
            error: error, by: by
        )
        pending.append(event)
        store.saveEvents(pending)
        onEvent(event)
    }

    private func saveGuard() { store.saveGuard(.init(snapshot: snapshot, handled: handled, focusByAwake: focusByAwake)) }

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
