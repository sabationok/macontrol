package dev.vitalii.macontrol.android.net

import dev.vitalii.macontrol.android.data.AddressType
import dev.vitalii.macontrol.android.data.ProfileAddress
import dev.vitalii.macontrol.android.data.ServerProfile
import java.net.HttpURLConnection
import java.net.URL

/** Finds which address of a profile answers now. Blocking: call it off the main thread. */
class AddressProber(private val timeoutMs: Int = 3000) {

    /** [address] is the first one that answered, null when none did. */
    data class Result(val address: ProfileAddress?, val tried: List<AddressType>)

    fun pick(profile: ServerProfile): Result {
        val tried = mutableListOf<AddressType>()
        for (address in profile.orderedAddresses()) {
            tried += address.type
            if (answers(address.url)) return Result(address, tried)
        }
        return Result(null, tried)
    }

    /** A GET of the base URL; 2xx and 3xx count as an answer (redirects are not followed). */
    private fun answers(url: String): Boolean {
        val connection = try {
            URL("$url/").openConnection() as HttpURLConnection
        } catch (_: java.io.IOException) {
            return false
        }
        return try {
            connection.connectTimeout = timeoutMs
            connection.readTimeout = timeoutMs
            connection.instanceFollowRedirects = false
            connection.requestMethod = "GET"
            connection.responseCode in 200..399
        } catch (_: java.io.IOException) {
            false
        } finally {
            connection.disconnect()
        }
    }
}
