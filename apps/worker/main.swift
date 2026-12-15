// mc-worker supervises plugins, runs one-shot system primitives, and relays JSON lines to the server.
import Foundation
import LocalAuthentication

// З аргументами це команда з терміналу (`mc-worker stop | status | help`, Cli/WorkerCli.swift), а не воркер: виконує
// її і виходить, нічого з нижчого не запускаючи (ні трампліна, ні передачі охорони).
WorkerCli.runIfCommand(CommandLine.arguments)

// Першим ділом: стати відповідальним за себе, щоб дозволи питались від імені воркера (System/Responsibility.swift).
Responsibility.disclaimIfNeeded()

/// Дорівнює version у apps/worker/package.json (build-worker.sh звіряє).
let workerVersion = "0.12.1"
/// Як часто стан іде серверу без запиту. Сервер вважає Mac офлайн після 30 с тиші.
let statePeriod: TimeInterval = 5
/// Як часто йде звіт трафіку (`TRAFFIC_REPORT_INTERVAL_MS`); сам `nettop` міряє близько 5 с.
let trafficPeriod: TimeInterval = 30
/// Як часто йде звіт процесора (`CPU_REPORT_INTERVAL_MS`); перший — через стільки ж після старту, бо потрібна база.
let cpuPeriod: TimeInterval = 10
// SIGTERM hands over worker.pid. SIGUSR1 asks the detached guard to end sessions.
for name in [SIGPIPE, SIGINT, SIGHUP, SIGTERM, WorkerCli.stopSignal] { signal(name, SIG_IGN) }

let store = GuardStore()
let terminateSource = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
terminateSource.setEventHandler { exitWorker() }
terminateSource.resume()
WorkerHandover.takeOver(store)
WorkerLog.write("worker \(workerVersion) started")

var orphan = false
var stopping = false
var guardStopped = false
var awaitingGuardAcks = Set<String>()

func send(type: String, data: [String: Any]) {
    guard !orphan else { return }
    JSONLine.send(type, data, to: STDOUT_FILENO)
}

let plugins = PluginSupervisor(forward: send)
let guardPlugin = GuardSupervisor(store: store, forward: { type, data in
    // A result of a plugin's own request goes only to that plugin, never to the other plugin or the server.
    if type == "result", plugins.routeResult(data) { return }
    if type == "result" || type == "guard.change" || type == "guard.state" || type == "guard.leases" { plugins.guardMessage(type, data) }
    if (type == "guardEvent" || type == "guard.change"), let id = data["id"] as? String { awaitingGuardAcks.insert(id) }
    send(type: type, data: data)
})

plugins.onGuardCommand = { type, data in
    if !stopping { guardPlugin.command(type, data) }
}

func exitWorker() -> Never {
    plugins.shutdown(immediately: true)
    store.removePid(ifOwnedBy: getpid())
    WorkerLog.write("worker exits")
    exit(0)
}

func finishStopIfAcknowledged() {
    if guardStopped && (orphan || awaitingGuardAcks.isEmpty) {
        guardPlugin.afterWrites { exitWorker() }
    }
}

guardPlugin.onStopped = {
    stopping = true
    guardStopped = true
    finishStopIfAcknowledged()
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { exitWorker() }
}

let stopSource = DispatchSource.makeSignalSource(signal: WorkerCli.stopSignal, queue: .main)
stopSource.setEventHandler {
    guard !stopping else { return }
    stopping = true
    guardPlugin.emergencyStop()
}
stopSource.resume()
send(type: "hello", data: ["version": workerVersion, "pid": Int(getpid()), "pending": []])

func serverGone() {
    orphan = true
    if !stopping || guardStopped { exitWorker() }
    plugins.shutdown()
}

/// Видані в системі дозволи (правила sudoers). `sudo -n -l` важчий за решту стану, тож перечитується рідше.
var grantedPermissions = SudoersRules.granted()
var stateTicks = 0
let wifi = WifiService()
let bluetooth = BluetoothScanner()
let networkPath = NetworkPath()

func sendState() {
    guard !stopping, !orphan else { return }
    stateTicks += 1
    if stateTicks % 3 == 0 { grantedPermissions = SudoersRules.granted() }
    let power = PowerService.battery()
    let thermal = PowerService.thermal()
    let lidClosed = ClamshellService.isClosed()
    let sleepBlocked = PowerService.isSleepBlocked() ?? false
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
}

// MARK: запити

/// Лише тип рядка: далі він розбирається за своєю формою.
struct Envelope: Decodable {
    let type: String
}

struct Message<Payload: Decodable>: Decodable {
    let data: Payload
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
    case "guard.snapshot":
        if !stopping, let message = JSONLine(bytes: data) { guardPlugin.configure(message.data) }
    case "guard.apply", "guard.release", "guard.ping":
        if !stopping, let message = JSONLine(bytes: data) { guardPlugin.command(message.type, message.data) }
    case "plugin.config":
        if let message = JSONLine(bytes: data) { plugins.configure(message.data) }
    case "guardAck":
        guard let message = JSONLine(bytes: data), let id = message.data["id"] as? String else { return }
        guardPlugin.ack(id)
        awaitingGuardAcks.remove(id)
        finishStopIfAcknowledged()
    default:
        return
    }
}

// MARK: старт

// Дозволів тут не питаємо: лише кнопка «Надати…» (requestAccess).
wifi.onChange = { sendState() }
bluetooth.onAccessChange = { sendState() }
bluetooth.onReport = { report in send(type: "proximity", data: report.json) }
networkPath.onChange = { sendState() }
sendState()
guardPlugin.connect()

// MARK: звіти трафіку й процесора

/// Заміри читають усі процеси (а `nettop` ще й чекає ~5 с), тож ідуть поза main; рядок шле main, як і решта.
let reportsQueue = DispatchQueue(label: "macontrol.reports", qos: .utility)

/// Повторює замір кожні `period` секунд, поки є кому слати. Наступний — лише після попереднього: не накладаються.
/// `measure` повертає nil, коли слати ще нічого (перший замір процесора — лише база).
func scheduleReport(_ type: String, every period: TimeInterval, after delay: TimeInterval = 0, _ measure: @escaping () -> [String: Any]?) {
    reportsQueue.asyncAfter(deadline: .now() + delay) {
        let data = measure()
        DispatchQueue.main.async {
            if orphan { return }
            if !stopping, let data { send(type: type, data: data) }
            scheduleReport(type, every: period, after: period, measure)
        }
    }
}

scheduleReport("traffic", every: trafficPeriod) { TrafficService.report() }
scheduleReport("cpu", every: cpuPeriod) { CpuService.report() }

let timer = DispatchSource.makeTimerSource(queue: .main)
timer.schedule(deadline: .now() + statePeriod, repeating: statePeriod)
timer.setEventHandler {
    if getppid() == 1 { serverGone() }
    sendState()
}
timer.resume()

// stdin читає окремий потік; сам запит виконується на main, як і таймер стану.
Thread.detachNewThread {
    while let line = readLine() {
        DispatchQueue.main.async { handle(line) }
    }
    DispatchQueue.main.async { serverGone() }
}

// Run loop, а не dispatchMain(): CoreLocation кличе делегата лише в run loop потоку, де його створили.
RunLoop.main.run()
