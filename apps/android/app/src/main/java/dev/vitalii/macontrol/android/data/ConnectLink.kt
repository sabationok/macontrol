package dev.vitalii.macontrol.android.data

/** What a pasted connect link tells the shell: a name for the server and the addresses to reach it. */
data class ConnectLink(val name: String, val addresses: List<ProfileAddress>) {

    companion object {
        /**
         * Seam for the connect link. Today: a plain http(s) URL of the Web UI gives one `lan` address.
         * TODO(android-piece2): read the fragment `#<scheme>:<v>.<base64url JSON>` (ticket, server name, identity
         * key fingerprint, addresses by type x provider) and the bare `<scheme>:<v>.…` text, as in skill
         * `webview-shell` § «Connecting to a server: one link».
         */
        fun parse(text: String): ConnectLink? {
            val t = text.trim()
            if (t.isEmpty() || t.any { it.isWhitespace() } || !t.contains("://")) return null
            val address = (ServerAddress.parse(t) as? ServerAddress.Parsed.Ok)?.address ?: return null
            return ConnectLink(address.host, listOf(ProfileAddress(AddressType.LAN, address.url)))
        }
    }
}
