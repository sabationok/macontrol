import Darwin
import Foundation

struct PluginHello: Codable {
    static let protocolVersion = 1

    enum Lifetime: String, Codable {
        case worker
        case detached
    }

    let id: String
    let version: String
    let `protocol`: Int
    let lifetime: Lifetime

    func send(to fd: Int32 = STDOUT_FILENO) {
        JSONLine.send("hello", [
            "id": id, "version": version, "protocol": self.protocol, "lifetime": lifetime.rawValue,
        ], to: fd)
    }
}

struct JSONLine {
    let type: String
    let data: [String: Any]

    init?(bytes: Data) {
        guard let object = (try? JSONSerialization.jsonObject(with: bytes)) as? [String: Any],
              let type = object["type"] as? String,
              let data = object["data"] as? [String: Any] else { return nil }
        self.type = type
        self.data = data
    }

    @discardableResult
    static func send(_ type: String, _ data: [String: Any], to fd: Int32) -> Bool {
        guard var bytes = try? JSONSerialization.data(withJSONObject: ["type": type, "data": data]) else { return false }
        bytes.append(0x0A)
        return writeAll(fd, bytes)
    }

    /// Call on a reader thread. Discard oversized records through the next newline.
    static func read(from handle: FileHandle, receive: (JSONLine) -> Void) {
        let limit = 8 * 1024 * 1024
        var pending = Data()
        var discarding = false
        let fd = handle.fileDescriptor
        var buffer = [UInt8](repeating: 0, count: 4096)
        while true {
            let count = buffer.withUnsafeMutableBytes { Darwin.read(fd, $0.baseAddress, $0.count) }
            if count < 0 && errno == EINTR { continue }
            guard count > 0 else { return }
            let chunk = buffer.prefix(count)
            var start = chunk.startIndex
            while start < chunk.endIndex {
                let newline = chunk[start...].firstIndex(of: 0x0A)
                let end = newline ?? chunk.endIndex
                if !discarding {
                    if pending.count + end - start <= limit {
                        pending.append(contentsOf: chunk[start..<end])
                    } else {
                        pending.removeAll(keepingCapacity: true)
                        discarding = true
                    }
                }
                guard let newline else { break }
                if !discarding, let line = JSONLine(bytes: pending) { receive(line) }
                pending.removeAll(keepingCapacity: true)
                discarding = false
                start = newline + 1
            }
        }
    }
}

func logToStderr(_ executable: String, _ text: String) {
    writeAll(STDERR_FILENO, Data("\(executable): \(text)\n".utf8))
}

@discardableResult
func writeAll(_ fd: Int32, _ data: Data) -> Bool {
    data.withUnsafeBytes { raw in
        guard var pointer = raw.baseAddress else { return true }
        var left = raw.count
        while left > 0 {
            let written = Darwin.write(fd, pointer, left)
            if written < 0 && errno == EINTR { continue }
            guard written > 0 else { return false }
            pointer += written
            left -= written
        }
        return true
    }
}
