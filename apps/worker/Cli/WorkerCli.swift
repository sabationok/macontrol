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
        if let pid = store.readPid(), WorkerHandover.isOurWorker(pid) {
            store.saveStop(request)
            kill(pid, stopSignal)
            say("Зупиняю воркер (pid \(pid))…")
            let deadline = Date().addingTimeInterval(stopWait)
            while kill(pid, 0) == 0 && Date() < deadline { usleep(100_000) }
            if kill(pid, 0) == 0 {
                say("Воркер не вийшов за \(Int(stopWait)) с.")
                WorkerLog.write("cli stop: worker \(pid) still running after \(Int(stopWait)) s")
            } else if store.loadStop() == nil {
                // Воркер сам усе зробив і стер запит. Сон перевіряємо ще раз: зупинка не має лишити Mac без сну.
                return finish(ended: nil)
            } else {
                // Старий воркер (без обробника) просто помер від сигналу: решту робимо самі.
                WorkerLog.write("cli stop: worker \(pid) exited without handling the stop, finishing here")
            }
        } else {
            say("Воркер не працює.")
        }
        store.removeStop()
        return stopHere(store, by: request.text)
    }

    /// Без живого воркера: та сама охорона з кешу закриває сесії, події лягають у кеш і дійдуть до сервера з `hello`
    /// наступного воркера.
    private static func stopHere(_ store: GuardStore, by caller: String) -> Code {
        let sessionGuard = SessionGuard(store: store)
        let outcome = sessionGuard.emergencyStop(by: caller)
        // Скорочення (фокус, кінець Awake) йдуть у своїй черзі й повертаються на main: чекаємо їх у run loop.
        var done = false
        sessionGuard.whenShortcutsDone(limit: 10) { done = true }
        while !done { RunLoop.main.run(until: Date().addingTimeInterval(0.1)) }
        WorkerLog.write("cli stop: ended \(outcome.ended.isEmpty ? "nothing" : outcome.ended.joined(separator: ", ")), sleep \(outcome.sleepError ?? "on")")
        return finish(ended: outcome.ended)
    }

    private static func finish(ended: [String]?) -> Code {
        if let ended {
            say(ended.isEmpty ? "Активних сесій не було." : "Закрито: \(ended.map(title).joined(separator: ", ")).")
        } else {
            say("Воркер зупинився сам; подробиці — у журналі.")
        }
        if PowerService.isSleepBlocked(), let error = PowerService.setSleepDisabled(false) {
            say("Сон НЕ ввімкнено: \(error). Виконай: sudo pmset -a disablesleep 0")
            WorkerLog.write("cli stop: sleep still disabled: \(error)")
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
        let snapshot = store.loadGuard().snapshot
        if let awake = snapshot?.awake { say("Awake до \(local(awake.until)).") }
        if let sleeper = snapshot?.sleeper { say("Sleeper: сон о \(local(sleeper.sleepAt)).") }
        if snapshot?.isActive != true { say("Сесій в охороні немає.") }
        say(PowerService.isSleepBlocked() ? "Сон вимкнено (disablesleep)." : "Сон увімкнено.")
        let pending = store.loadEvents().count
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

    private static func title(_ session: String) -> String { session == "awake" ? "Awake" : "Sleeper" }

    private static func local(_ iso: String) -> String {
        guard let date = IsoDate.parse(iso) else { return iso }
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm, d MMMM"
        return formatter.string(from: date)
    }
}
