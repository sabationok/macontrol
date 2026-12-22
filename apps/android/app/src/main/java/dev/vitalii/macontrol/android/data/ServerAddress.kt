package dev.vitalii.macontrol.android.data

import java.net.URI
import java.net.URISyntaxException
import java.util.Locale

/** A validated server root such as `http://192.168.1.20:3000`: scheme, host and a non-default port, nothing else. */
class ServerAddress private constructor(val url: String, val host: String, val origin: String) {

    /** True when [other] points at the same scheme, host and effective port. */
    fun isSameOrigin(other: String?): Boolean = other != null && originOf(other) == origin

    override fun toString(): String = url

    sealed interface Parsed {
        data class Ok(val address: ServerAddress) : Parsed
        enum class Error : Parsed { EMPTY, INVALID, SCHEME, NO_HOST }
    }

    companion object {
        /**
         * Accepts an http(s) URL or a bare `host:port` (taken as http). Path, query and fragment are dropped:
         * the Web UI is served from the server root, and a pasted link may carry a page and a fragment.
         */
        fun parse(input: String): Parsed {
            val text = input.trim().trimEnd('/')
            if (text.isEmpty()) return Parsed.Error.EMPTY
            val full = if (text.contains("://")) text else "http://$text"
            val uri = try {
                URI(full)
            } catch (_: URISyntaxException) {
                return Parsed.Error.INVALID
            }
            val scheme = uri.scheme?.lowercase(Locale.ROOT) ?: return Parsed.Error.SCHEME
            if (scheme != "http" && scheme != "https") return Parsed.Error.SCHEME
            val host = uri.host?.lowercase(Locale.ROOT)
            if (host.isNullOrEmpty() || uri.rawUserInfo != null) return Parsed.Error.NO_HOST
            val defaultPort = if (scheme == "http") 80 else 443
            val port = if (uri.port == -1 || uri.port == defaultPort) "" else ":${uri.port}"
            val url = "$scheme://$host$port"
            return Parsed.Ok(ServerAddress(url, host, originOf(url) ?: return Parsed.Error.INVALID))
        }

        /**
         * `scheme://host:port` with the default port spelled out, so `http://h` and `http://h:80`
         * compare equal. Null for anything that is not http(s).
         */
        fun originOf(url: String): String? {
            val uri = try {
                URI(url)
            } catch (_: URISyntaxException) {
                return null
            }
            val scheme = uri.scheme?.lowercase(Locale.ROOT) ?: return null
            val defaultPort = when (scheme) {
                "http" -> 80
                "https" -> 443
                else -> return null
            }
            val host = uri.host?.lowercase(Locale.ROOT)?.takeIf { it.isNotEmpty() } ?: return null
            val port = if (uri.port == -1) defaultPort else uri.port
            return "$scheme://$host:$port"
        }
    }
}
