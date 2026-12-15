import Darwin
import Foundation

/// Команди з терміналу: `mc-worker stop | status | help` (або через посилання `macontrol`, scripts/install-cli.sh).
/// Це другий запуск того самого бінарника: він не стає воркером, а знаходить живий за `worker.pid` і дає йому знати.
/// Працює без аппки й сервера, без sudo (сон повертає те саме правило sudoers, що й у воркера).
enum WorkerCli {
    /// Сигнал аварійної зупинки. Не SIGTERM: той означає передачу охорони новому воркеру («вийти, сон не чіпати»).
    static let stopSignal = SIGUSR1
    /// Скільки чекаємо, поки воркер зупиниться (скорочення кінця Awake можуть забрати кілька секунд).
    static let stopWait: TimeInterval = 20

    enum Code: Int32 {
        case ok = 0
        /// stop: сон не повернуто; status: воркер не працює.
        case failed = 1
        case usage = 64
    }

    /// Аргументи є — це команда, а не воркер. Повертає керування лише без аргументів.
    static func runIfCommand(_ arguments: [String]) {
        guard arguments.count > 1 else { return }
        // Повідомлення про вихід сироти чи передачу не потрібні: команда не воркер, але pid-файл і кеш — спільні.
        signal(SIGPIPE, SIG_IGN)
        let code: Code
        switch arguments[1] {
        case "stop": code = stop()
        case "status": code = status()
        case "help", "-h", "--help": code = help(.ok)
        default:
            FileHandle.standardError.write(Data("Невідома команда: \(arguments[1])\n\n".utf8))
            code = help(.usage)
        }
        exit(code.rawValue)
    }

    // MARK: stop

    static func stop() -> Code {
        let store = GuardStore()
        let request = StopRequest.current()
        WorkerLog.write("cli stop: requested by \(request.text)")
        defer { store.removeStop(ifOwnedBy: request) }
        guard store.saveStop(request) else {
            say("Не вдалося записати запит аварійної зупинки.")
            return .failed
        }

        let worker = store.readPid().flatMap { WorkerHandover.isOurWorker($0) ? $0 : nil }
        if let worker {
            kill(worker, stopSignal)
            say("Зупиняю воркер (pid \(worker))…")
        }

        let deadline = Date().addingTimeInterval(stopWait)
        var fallback: Process?
        var signalledGuard: pid_t?
        while Date() < deadline {
            let workerAlive = worker.map(WorkerHandover.isOurWorker) ?? false
            if store.loadStop() == nil && !workerAlive { break }
            let guardPid = store.readGuardPid().flatMap {
                WorkerHandover.isOurProcess($0, named: GuardPlugin.executableName) ? $0 : nil
            }
            if store.loadStop() != nil {
                if let guardPid, signalledGuard != guardPid {
                    kill(guardPid, stopSignal)
                    signalledGuard = guardPid
                } else if guardPid == nil && fallback == nil {
                    do {
                        fallback = try GuardPlugin.launch(["--stop"])
                    } catch {
                        WorkerLog.write("cli stop: cannot launch mc-guard: \(error.localizedDescription)")
                        break
                    }
                }
            }
            RunLoop.main.run(until: Date().addingTimeInterval(0.1))
        }

        if store.loadStop() != nil || PowerService.isSleepBlocked() != false {
            say("Аварійну зупинку не підтверджено. Журнал: \(WorkerLog.url.path)")
            return .failed
        }
        if let worker, WorkerHandover.isOurWorker(worker) {
            say("Воркер не вийшов за \(Int(stopWait)) с.")
            return .failed
        }
        say("Сон увімкнено. Журнал: \(WorkerLog.url.path)")
        return .ok
    }

    // MARK: status

    static func status() -> Code {
        let store = GuardStore()
        let pid = store.readPid().flatMap { WorkerHandover.isOurWorker($0) ? $0 : nil }
        say(pid.map { "Воркер працює (pid \($0))." } ?? "Воркер не працює.")
        let guardPid = store.readGuardPid().flatMap {
            WorkerHandover.isOurProcess($0, named: GuardPlugin.executableName) ? $0 : nil
        }
        say(guardPid.map { "Запобіжник працює (pid \($0))." } ?? "Запобіжник не працює.")
        let cache = store.loadLeases().cache
        for lease in cache.leases {
            let caption = lease.restoring == nil ? "Оренда" : "Повернення налаштувань"
            let until = lease.until.map { " до \(local(IsoDate.string($0)))" } ?? ""
            say("\(caption): \(lease.change.title)\(until).")
        }
        if cache.leases.isEmpty { say("Активних оренд немає.") }
        switch PowerService.isSleepBlocked() {
        case true?: say("Сон вимкнено (disablesleep).")
        case false?: say("Сон увімкнено.")
        case nil: say("Стан сну невідомий (pmset не відповів).")
        }
        let pending = cache.pending.count + cache.sessions.count
        if pending > 0 { say("Подій, яких сервер ще не отримав: \(pending).") }
        return pid == nil ? .failed : .ok
    }

    // MARK: help

    @discardableResult
    static func help(_ code: Code) -> Code {
        let text = """
        mc-worker — воркер MaControl. Без аргументів його запускає сервер; з терміналу — команди:

          stop     Аварійна зупинка: закрити Awake і Sleeper, увімкнути сон, стерти збережену сесію
                   і зупинити воркер. Сервер (якщо живий) запише кінець сесії і надішле сповіщення,
                   а за кілька секунд запустить чистий воркер. Без воркера команда сама вмикає сон.
          status   Чи працює воркер, яку сесію він охороняє, чи вимкнено сон.
          help     Ця довідка.

        Код виходу: 0 — гаразд, 1 — stop не ввімкнув сон / status: воркер не працює, 64 — невідома команда.
        Журнал: \(WorkerLog.url.path)
        """
        say(text)
        return code
    }

    // MARK: допоміжне

    private static func say(_ text: String) {
        FileHandle.standardOutput.write(Data((text + "\n").utf8))
    }

    private static func local(_ iso: String) -> String {
        guard let date = IsoDate.parse(iso) else { return iso }
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm, d MMMM"
        return formatter.string(from: date)
    }
}
