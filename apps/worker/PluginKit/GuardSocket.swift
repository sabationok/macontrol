import Darwin
import Foundation

enum GuardPlugin {
    static let version = "2.0.0"
    static let executableName = "mc-guard"

    static var executable: URL {
        Bundle.main.executableURL!.resolvingSymlinksInPath().deletingLastPathComponent()
            .appendingPathComponent("plugins/\(executableName)")
    }

    static func launch(_ arguments: [String] = []) throws -> Process {
        let process = Process()
        process.executableURL = executable
        process.arguments = arguments
        process.standardInput = FileHandle.nullDevice
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        try process.run()
        return process
    }
}

enum GuardSocket {
    static func open(_ url: URL, listening: Bool = false) -> Int32? {
        var address = sockaddr_un()
        let path = url.path.utf8CString
        guard path.count <= MemoryLayout.size(ofValue: address.sun_path) else {
            WorkerLog.write("guard socket path exceeds sun_path: \(url.path)")
            return nil
        }
        address.sun_family = sa_family_t(AF_UNIX)
        let size = socklen_t(MemoryLayout<sockaddr_un>.size)
        address.sun_len = UInt8(size)
        withUnsafeMutableBytes(of: &address.sun_path) { $0.copyBytes(from: path.map(UInt8.init(bitPattern:))) }

        let fd = socket(AF_UNIX, SOCK_STREAM, 0)
        guard fd >= 0 else { return nil }
        _ = fcntl(fd, F_SETFD, FD_CLOEXEC)
        if !listening && fcntl(fd, F_SETFL, O_NONBLOCK) != 0 { close(fd); return nil }
        let result = withUnsafePointer(to: &address) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                listening ? bind(fd, $0, size) : connect(fd, $0, size)
            }
        }
        guard result == 0 else { close(fd); return nil }
        if !listening && fcntl(fd, F_SETFL, 0) != 0 { close(fd); return nil }
        if listening && (chmod(url.path, 0o600) != 0 || listen(fd, 8) != 0) {
            close(fd)
            return nil
        }
        return fd
    }
}

/// A reader and serialized writer own the descriptor until their last queued operation ends.
final class GuardPeer: @unchecked Sendable {
    private let handle: FileHandle
    private let writes = DispatchQueue(label: "macontrol.guard.socket.write")

    init(_ fd: Int32) {
        _ = fcntl(fd, F_SETFD, FD_CLOEXEC)
        var timeout = timeval(tv_sec: 2, tv_usec: 0)
        setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &timeout, socklen_t(MemoryLayout<timeval>.size))
        handle = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
    }

    func read(receive: @escaping (JSONLine) -> Void, ended: @escaping () -> Void) {
        Thread.detachNewThread { [self] in
            JSONLine.read(from: handle) { line in DispatchQueue.main.async { receive(line) } }
            DispatchQueue.main.async(execute: ended)
        }
    }

    func send(_ type: String, _ data: [String: Any], completion: ((Bool) -> Void)? = nil) {
        writes.async { [self] in
            let sent = JSONLine.send(type, data, to: handle.fileDescriptor)
            if !sent { disconnect() }
            if let completion { DispatchQueue.main.async { completion(sent) } }
        }
    }

    func afterWrites(_ done: @escaping () -> Void) {
        writes.async { DispatchQueue.main.async(execute: done) }
    }

    func disconnect() {
        shutdown(handle.fileDescriptor, SHUT_RDWR)
    }
}
