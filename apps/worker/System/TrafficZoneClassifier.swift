import Darwin

enum TrafficZoneClassifier {
    enum Zone: String {
        case mac, lan, internet
    }

    static func classify(local: Substring, remote: Substring) -> Zone {
        if remote.isEmpty || remote.first == "*" {
            return zone(of: local) == .mac ? .mac : .lan
        }
        return zone(of: remote) ?? .internet
    }

    private static func zone(of endpoint: Substring) -> Zone? {
        if endpoint.first == "[", let bracket = endpoint.firstIndex(of: "]") {
            return addressZone(endpoint[endpoint.index(after: endpoint.startIndex)..<bracket].prefix(while: { $0 != "%" }))
        }

        // nettop може відділяти числовий порт крапкою або двокрапкою.
        for separator: Character in [".", ":"] {
            if let port = endpoint.lastIndex(of: separator),
               UInt16(endpoint[endpoint.index(after: port)...]) != nil || endpoint[endpoint.index(after: port)...] == "*",
               let zone = addressZone(endpoint[..<port].prefix(while: { $0 != "%" })) {
                return zone
            }
        }
        return addressZone(endpoint.prefix(while: { $0 != "%" }))
    }

    private static func addressZone(_ address: Substring) -> Zone? {
        let host = String(address)
        var ipv4 = in_addr()
        if inet_pton(AF_INET, host, &ipv4) == 1 {
            return withUnsafeBytes(of: ipv4) { ipv4Zone($0) }
        }

        var ipv6 = in6_addr()
        guard inet_pton(AF_INET6, host, &ipv6) == 1 else { return nil }
        return withUnsafeBytes(of: ipv6) { bytes in
            if bytes.prefix(15).allSatisfy({ $0 == 0 }) && bytes[15] == 1 { return .mac }
            if bytes.prefix(10).allSatisfy({ $0 == 0 }) && bytes[10] == 255 && bytes[11] == 255 {
                return ipv4Zone(UnsafeRawBufferPointer(rebasing: bytes[12..<16]))
            }
            // Link-local, ULA (включно з Tailscale) і мультикаст.
            if (bytes[0] == 0xfe && bytes[1] & 0xc0 == 0x80) || bytes[0] & 0xfe == 0xfc || bytes[0] == 0xff {
                return .lan
            }
            return .internet
        }
    }

    private static func ipv4Zone(_ bytes: UnsafeRawBufferPointer) -> Zone {
        if bytes[0] == 127 { return .mac }
        switch (bytes[0], bytes[1]) {
        case (10, _), (172, 16...31), (192, 168), (169, 254), (100, 64...127), (224...239, _):
            return .lan
        default:
            return bytes.allSatisfy { $0 == 255 } ? .lan : .internet
        }
    }
}
