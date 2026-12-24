package dev.vitalii.macontrol.android.data

import java.util.Locale

/** How an address reaches the Mac. A registry-like enum: a new type is one more entry (labels live in the UI). */
enum class AddressType(val wire: String) {
    LAN("lan"),
    PRIVATE("private"),
    TUNNEL("tunnel"),
    LOCAL("local");

    companion object {
        fun fromWire(value: String?): AddressType? = entries.firstOrNull { it.wire == value }

        /** A best guess for an address the user types by hand; a link will carry the real type later. */
        fun guess(host: String): AddressType {
            val h = host.lowercase(Locale.ROOT)
            if (h == "localhost" || h == "[::1]" || h.startsWith("127.") || h == "10.0.2.2") return LOCAL
            if (h.endsWith(".ts.net") || isCgnat(h)) return PRIVATE
            return LAN
        }

        // Tailscale gives 100.64.0.0/10.
        private fun isCgnat(host: String): Boolean {
            val parts = host.split('.')
            if (parts.size != 4 || parts[0] != "100") return false
            val second = parts[1].toIntOrNull() ?: return false
            return second in 64..127
        }
    }
}
