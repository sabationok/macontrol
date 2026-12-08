// Воркер MaControl: маленький процес на чистому Swift (без SwiftUI і AppKit), єдиний, хто звертається до macOS.
// Його запускає сервер (NestJS). Протокол — JSON-рядки: запити зі stdin, стан і відповіді в stdout
// (contracts/src/worker.ts). Воркер нічого не вирішує: виконує примітив і звітує стан. Виняток — охорона сесій
// (Guard/SessionGuard.swift): за знімком сервера воркер сам завершує Awake і Sleeper і живе далі «сиротою», якщо
// сервер зник посеред сесії.
// Системні сервіси — у System/, охорона — у Guard/, список файлів у scripts/build-worker.sh.
// Воркер — фоновий бандл MaControlWorker.app: дозволи Bluetooth і геолокації (назва Wi-Fi) macOS видає саме йому.
import Foundation
import LocalAuthentication

// З аргументами це команда з терміналу (`mc-worker stop | status | help`, Cli/WorkerCli.swift), а не воркер: виконує
// її і виходить, нічого з нижчого не запускаючи (ні трампліна, ні передачі охорони).
WorkerCli.runIfCommand(CommandLine.arguments)

// Першим ділом: стати відповідальним за себе, щоб дозволи питались від імені воркера (System/Responsibility.swift).
Responsibility.disclaimIfNeeded()

/// Дорівнює version у apps/worker/package.json (build-worker.sh звіряє).
let workerVersion = "0.10.0"
/// Як часто стан іде серверу без запиту. Сервер вважає Mac офлайн після 30 с тиші.
let statePeriod: TimeInterval = 5
/// Як часто охорона перевіряє час.
let guardPeriod: TimeInterval = 1
/// Як часто йде звіт памʼяті (`MEMORY_REPORT_INTERVAL_MS` у контракті).
let memoryPeriod: TimeInterval = 15
/// Як часто йде звіт трафіку (`TRAFFIC_REPORT_INTERVAL_MS`); сам `nettop` міряє близько 5 с.
let trafficPeriod: TimeInterval = 30
/// Як часто йде звіт процесора (`CPU_REPORT_INTERVAL_MS`); перший — через стільки ж після старту, бо потрібна база.
let cpuPeriod: TimeInterval = 10
/// Сирота (сервер зник) охороняє не довше за це; далі повертає сон, якщо Awake ще діє, і виходить.
let orphanLimit: TimeInterval = 24 * 60 * 60

// MARK: сигнали

// Сервера може вже не бути: запис у закритий канал не має вбити воркер посеред сесії.
signal(SIGPIPE, SIG_IGN)
// Ctrl-C / закритий термінал зупиняють сервер; воркер дізнається про це з кінця stdin і вирішує сам (сирота).
signal(SIGINT, SIG_IGN)
signal(SIGHUP, SIG_IGN)
// SIGUSR1 — аварійна зупинка з терміналу (`mc-worker stop`); обробник нижче, коли охорона вже є.
signal(WorkerCli.stopSignal, SIG_IGN)

let store = GuardStore()
// SIGTERM шле новий воркер (WorkerHandover): вийти одразу, сон не чіпати — охорону бере новий.
signal(SIGTERM, SIG_IGN)
let terminateSource = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
terminateSource.setEventHandler { exitWorker() }
terminateSource.resume()

// Старий воркер-сирота виходить, і лише тоді читаємо кеш, який він міг щойно дописати.
WorkerHandover.takeOver(store)
let sessionGuard = SessionGuard(store: store)
WorkerLog.write("worker \(workerVersion) started\(sessionGuard.isActive ? ", guarding a cached session" : "")")
let stopSource = DispatchSource.makeSignalSource(signal: WorkerCli.stopSignal, queue: .main)
stopSource.setEventHandler { emergencyStop() }
stopSource.resume()

// MARK: вихід

/// Сервер закрив канал або зник (`getppid() == 1`): рядки слати нікому.
var orphan = false

/// Рядки пишуться з main-черги, тож не перемішуються. write(2), а не FileHandle: у закритий канал FileHandle кидає
/// виняток Objective-C і валить процес.
func send(type: String, data: [String: Any]) {
    guard !orphan, var line = try? JSONSerialization.data(withJSONObject: ["type": type, "data": data]) else { return }
    line.append(0x0A)
    writeAll(1, line)
}

func exitWorker() -> Never {
    store.removePid(ifOwnedBy: getpid())
    WorkerLog.write("worker exits")
    exit(0)
}

// MARK: аварійна зупинка

/// Воркер зупиняється: нові знімки не беремо (сесію закрито; новий воркер отримає знімок сервера після `hello`).
var stopping = false

/// `mc-worker stop` (SIGUSR1): закрити сесії, повернути сон, стерти кеш знімка, події — серверу, вийти. Сервер, якщо
/// живий, запише кінець сесії з Telegram і запустить новий воркер; мертвий — подія лишиться в кеші до наступного `hello`.
func emergencyStop() {
    guard !stopping else { return }
    stopping = true
    let caller = store.loadStop()?.text
    log("emergency stop requested by \(caller ?? "unknown (signal without a request)")")
    let outcome = sessionGuard.emergencyStop(by: caller)
    log("emergency stop: ended \(outcome.ended.isEmpty ? "nothing" : outcome.ended.joined(separator: ", ")), sleep \(outcome.sleepError ?? "on")")
    sessionGuard.whenShortcutsDone(limit: 10) {
        store.removeStop()
        exitAfterAck(deadline: Date().addingTimeInterval(2))
    }
}

/// Дати серверу підтвердити події, щоб вони не прийшли вдруге з `hello` (він і так відкине повтор за id).
func exitAfterAck(deadline: Date) {
    if orphan || sessionGuard.pending.isEmpty || Date() >= deadline { exitWorker() }
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { exitAfterAck(deadline: deadline) }
}

/// Сервер зник. Без охорони виходимо, як раніше; з охороною — стежимо далі, доки вона не вичерпається (тоді виходимо
/// в `onSettled`), але не довше за `orphanLimit`.
func becomeOrphan(_ why: String) {
    guard !orphan else { return }
    orphan = true
    guard sessionGuard.isActive else { exitWorker() }
    log("\(why): server gone, guarding alone until the guard runs out (at most 24 h)")
    DispatchQueue.main.asyncAfter(deadline: .now() + orphanLimit) {
        if sessionGuard.hasAwake, let error = PowerService.setSleepDisabled(false) { log("orphan limit: \(error)") }
        exitWorker()
    }
}

/// Видані в системі дозволи (правила sudoers). `sudo -n -l` важчий за решту стану, тож перечитується рідше.
var grantedPermissions = SudoersRules.granted()
var stateTicks = 0
let wifi = WifiService()
let bluetooth = BluetoothScanner()
let networkPath = NetworkPath()

func sendState() {
    stateTicks += 1
    if stateTicks % 3 == 0 { grantedPermissions = SudoersRules.granted() }
    let power = PowerService.battery()
    let thermal = PowerService.thermal()
    let lidClosed = ClamshellService.isClosed()
    let sleepBlocked = PowerService.isSleepBlocked()
    send(type: "state", data: [
        "host": Host.current().localizedName ?? "Mac",
        "battery": orNull(power.percent),
        "power": power.percent == nil ? "unknown" : (power.onAC ? "AC" : "BAT"),
        "thermal": thermal,
        "lidClosed": lidClosed,
        "sleepBlocked": sleepBlocked,
        // Без дозволу геолокації macOS віддає nil.
        "ssid": orNull(wifi.ssid),
        // Дорога мережа (хотспот, мобільний інтернет, «Режим низького трафіку»); null — ще невідомо.
        "networkCostly": orNull(networkPath.costly),
        // MAC роутера: ключ мережі на сервері; null — мережі немає чи шлюз ще не в ARP.
        "routerMac": orNull(networkPath.routerMac),
        "volume": orNull(SoundService.volume()),
        "muted": SoundService.isMuted() ?? false,
        "brightness": orNull(BrightnessService.brightness()),
        "idleSeconds": Int(DisplayService.idleSeconds()),
        "granted": grantedPermissions.map(\.rawValue).sorted(),
        // Дозволи macOS воркера; запит — лише через requestAccess.
        "access": ["location": wifi.access, "bluetooth": BluetoothScanner.access],
    ])
    sessionGuard.observe(GuardReading(power: power, thermal: thermal, lidClosed: lidClosed, sleepBlocked: sleepBlocked))
}

// MARK: запити

/// Лише тип рядка: далі він розбирається за своєю формою.
struct Envelope: Decodable {
    let type: String
}

struct Message<Payload: Decodable>: Decodable {
    let data: Payload
}

struct GuardAck: Decodable {
    let id: String
}

enum Request {
    struct Body: Decodable {
        let id: String
        let action: String
        let value: Value?
        /// Назва дозволу для permissionGrant / permissionRevoke.
        let name: String?
    }

    enum Value: Decodable {
        case number(Double)
        case bool(Bool)

        init(from decoder: Decoder) throws {
            let container = try decoder.singleValueContainer()
            if let flag = try? container.decode(Bool.self) { self = .bool(flag) } else { self = .number(try container.decode(Double.self)) }
        }

        /// Відсоток 0…100.
        var percent: Int? {
            guard case .number(let raw) = self, (0.0...100.0).contains(raw) else { return nil }
            return Int(raw)
        }

        var flag: Bool? {
            guard case .bool(let flag) = self else { return nil }
            return flag
        }
    }
}

/// nil — виконано; інакше текст помилки.
func perform(_ request: Request.Body) -> String? {
    switch request.action {
    case "lock":
        // false означає лише, що приватний виклик блокування недоступний: екран усе одно гасне.
        return LockService.lockAndSleepDisplay() ? nil : "lock unavailable, display turned off only"
    case "displayOff":
        DisplayService.sleepNow()
        return nil
    case "volume":
        guard let percent = request.value?.percent else { return "volume needs 0…100" }
        return SoundService.setVolume(percent) ? nil : "output device has no volume control"
    case "mute":
        guard let muted = request.value?.flag else { return "mute needs true or false" }
        return SoundService.setMuted(muted) ? nil : "output device has no mute control"
    case "brightness":
        guard let percent = request.value?.percent else { return "brightness needs 0…100" }
        return BrightnessService.setBrightness(percent) ? nil : "no built-in display"
    case "sleepDisabled":
        guard let disabled = request.value?.flag else { return "sleepDisabled needs true or false" }
        return PowerService.setSleepDisabled(disabled)
    case "sleepNow":
        PowerService.sleepNow()
        return nil
    case "shortcut":
        // Скорочення з «Команд», яке створив власник: `name` — його назва. Виконується синхронно, як і решта примітивів.
        guard let name = request.name, !name.isEmpty else { return "shortcut needs a name" }
        return ShortcutService.run(name)
    case "requestAccess":
        switch request.name {
        case "location": wifi.requestAccess()
        case "bluetooth": bluetooth.requestAccess()
        default: return "requestAccess needs location or bluetooth"
        }
        return nil
    case "bluetoothScan":
        guard let enabled = request.value?.flag else { return "bluetoothScan needs true or false" }
        bluetooth.set(enabled: enabled, target: request.name.flatMap { $0.isEmpty ? nil : $0 })
        return nil
    default:
        return "unknown action \(request.action)"
    }
}

/// Видати або відкликати дозвіл: системне вікно пароля може висіти довго, тож чекаємо його поза головною чергою.
func changePermission(_ request: Request.Body, grant: Bool) {
    guard let permission = request.name.flatMap(AppPermission.init(rawValue:)) else {
        return finish(request, error: "unknown permission \(request.name ?? "")")
    }
    DispatchQueue.global().async {
        let outcome = grant ? SudoersRules.grant(permission) : SudoersRules.revoke(permission)
        DispatchQueue.main.async {
            grantedPermissions = SudoersRules.granted()
            switch outcome {
            case .done: finish(request, error: nil)
            case .cancelled: finish(request, error: "cancelled")
            case .failed(let message): finish(request, error: message)
            }
        }
    }
}

/// Touch ID або пароль Mac: системне вікно висить, доки власник не відповість, тож чекаємо поза головною чергою.
/// `.deviceOwnerAuthentication` сам переходить на пароль, коли Touch ID немає чи він заблокований.
func authenticate(_ request: Request.Body) {
    let context = LAContext()
    var failure: NSError?
    guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &failure) else {
        return finish(request, error: failure?.localizedDescription ?? "authentication unavailable")
    }
    let reason = request.name.flatMap { $0.isEmpty ? nil : $0 } ?? "підтвердити дію MaControl"
    context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { success, error in
        DispatchQueue.main.async {
            if success { return finish(request, error: nil) }
            let code = (error as? LAError)?.code
            let cancelled = code == .userCancel || code == .appCancel || code == .systemCancel
            finish(request, error: cancelled ? "cancelled" : (error?.localizedDescription ?? "authentication failed"))
        }
    }
}

func finish(_ request: Request.Body, error: String?) {
    var result: [String: Any] = ["id": request.id, "ok": error == nil]
    if let error { result["error"] = error }
    send(type: "result", data: result)
    sendState()
}

func handle(_ line: String) {
    let decoder = JSONDecoder()
    guard let data = line.data(using: .utf8), let envelope = try? decoder.decode(Envelope.self, from: data) else { return }
    switch envelope.type {
    case "request":
        guard let request = try? decoder.decode(Message<Request.Body>.self, from: data).data else { return }
        switch request.action {
        case "permissionGrant": changePermission(request, grant: true)
        case "permissionRevoke": changePermission(request, grant: false)
        case "authenticate": authenticate(request)
        default: finish(request, error: perform(request))
        }
    case "guard":
        if stopping { return }
        guard let snapshot = try? decoder.decode(Message<WorkerGuard>.self, from: data).data else {
            return log("bad guard: \(line.prefix(200))")
        }
        sessionGuard.apply(snapshot)
    case "guardAck":
        guard let ack = try? decoder.decode(Message<GuardAck>.self, from: data).data else { return }
        sessionGuard.ack(ack.id)
    default:
        return
    }
}

// MARK: старт

send(type: "hello", data: [
    "version": workerVersion,
    "pid": Int(ProcessInfo.processInfo.processIdentifier),
    // Сервер однаково надішле свій знімок (його сховище головне); непідтверджені події він запише й підтвердить.
    "guard": orNull(sessionGuard.snapshot?.json),
    "pending": sessionGuard.pending.map(\.json),
])
sessionGuard.onEvent = { event in send(type: "guardEvent", data: event.json) }
sessionGuard.onNotice = { notice in send(type: "notice", data: notice.json) }
// Сирота виходить, щойно охороняти більше нічого.
sessionGuard.onSettled = { if orphan && !sessionGuard.isActive { exitWorker() } }
// Дозволів тут не питаємо: лише кнопка «Надати…» (requestAccess).
wifi.onChange = { sendState() }
bluetooth.onAccessChange = { sendState() }
bluetooth.onReport = { report in send(type: "proximity", data: report.json) }
networkPath.onChange = { sendState() }
sendState()

// MARK: звіти памʼяті, трафіку й процесора

/// Заміри читають усі процеси (а `nettop` ще й чекає ~5 с), тож ідуть поза main; рядок шле main, як і решта.
let reportsQueue = DispatchQueue(label: "macontrol.reports", qos: .utility)

/// Повторює замір кожні `period` секунд, поки є кому слати. Наступний — лише після попереднього: не накладаються.
/// `measure` повертає nil, коли слати ще нічого (перший замір процесора — лише база).
func scheduleReport(_ type: String, every period: TimeInterval, after delay: TimeInterval = 0, _ measure: @escaping () -> [String: Any]?) {
    reportsQueue.asyncAfter(deadline: .now() + delay) {
        let data = measure()
        DispatchQueue.main.async {
            if orphan { return }
            if let data { send(type: type, data: data) }
            scheduleReport(type, every: period, after: period, measure)
        }
    }
}

scheduleReport("memory", every: memoryPeriod) { MemoryService.report() }
scheduleReport("traffic", every: trafficPeriod) { TrafficService.report() }
scheduleReport("cpu", every: cpuPeriod) { CpuService.report() }

let timer = DispatchSource.makeTimerSource(queue: .main)
timer.schedule(deadline: .now() + statePeriod, repeating: statePeriod)
timer.setEventHandler {
    // Трамплін (Responsibility) або сервер зник: служити нікому, лишається охорона.
    if getppid() == 1 { becomeOrphan("parent gone") }
    // Сирота не читає повного стану (слати його нікому), лише те, що потрібне охороні.
    if orphan { sessionGuard.observe(.read()) } else { sendState() }
}
timer.resume()

let guardTimer = DispatchSource.makeTimerSource(queue: .main)
guardTimer.schedule(deadline: .now(), repeating: guardPeriod)
guardTimer.setEventHandler { sessionGuard.tick() }
guardTimer.resume()

// stdin читає окремий потік; сам запит виконується на main, як і таймер стану.
Thread.detachNewThread {
    while let line = readLine() {
        DispatchQueue.main.async { handle(line) }
    }
    // Сервер закрив канал або завершився: служити нікому, лишається охорона.
    DispatchQueue.main.async { becomeOrphan("stdin closed") }
}

// Run loop, а не dispatchMain(): CoreLocation кличе делегата лише в run loop потоку, де його створили.
RunLoop.main.run()
