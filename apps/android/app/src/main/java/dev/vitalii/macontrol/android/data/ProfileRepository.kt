package dev.vitalii.macontrol.android.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** The stored list of servers and which one is active. Plain SharedPreferences JSON: nothing secret lives here yet. */
class ProfileRepository(context: Context) {

    private val prefs = context.applicationContext.getSharedPreferences("profiles", Context.MODE_PRIVATE)

    fun all(): List<ServerProfile> {
        val raw = prefs.getString(KEY_LIST, null) ?: return emptyList()
        return try {
            val array = JSONArray(raw)
            (0 until array.length()).mapNotNull { decode(array.getJSONObject(it)) }
        } catch (_: org.json.JSONException) {
            emptyList()
        }
    }

    fun find(id: String): ServerProfile? = all().firstOrNull { it.id == id }

    fun active(): ServerProfile? = prefs.getString(KEY_ACTIVE, null)?.let(::find)

    fun setActive(id: String) {
        prefs.edit().putString(KEY_ACTIVE, id).apply()
    }

    /** Adds a profile (or returns the stored one that already has one of these addresses) and makes it active. */
    fun addAndActivate(name: String, addresses: List<ProfileAddress>): ServerProfile {
        val known = all()
        val existing = known.firstOrNull { p -> p.addresses.any { a -> addresses.any { it.url == a.url } } }
        val profile = existing ?: ServerProfile(UUID.randomUUID().toString(), name, addresses)
        if (existing == null) save(known + profile)
        setActive(profile.id)
        return profile
    }

    fun markUsed(id: String, url: String) {
        save(all().map { if (it.id == id) it.copy(lastUsedUrl = url) else it })
    }

    fun remove(id: String) {
        save(all().filterNot { it.id == id })
        if (prefs.getString(KEY_ACTIVE, null) == id) prefs.edit().remove(KEY_ACTIVE).apply()
    }

    private fun save(list: List<ServerProfile>) {
        prefs.edit().putString(KEY_LIST, JSONArray(list.map(::encode)).toString()).apply()
    }

    private fun encode(p: ServerProfile) = JSONObject()
        .put("id", p.id)
        .put("name", p.name)
        .put("lastUsedUrl", p.lastUsedUrl ?: JSONObject.NULL)
        .put(
            "addresses",
            JSONArray(p.addresses.map { JSONObject().put("type", it.type.wire).put("url", it.url) }),
        )

    private fun decode(o: JSONObject): ServerProfile? {
        val list = o.optJSONArray("addresses") ?: return null
        val addresses = (0 until list.length()).mapNotNull { i ->
            val a = list.optJSONObject(i) ?: return@mapNotNull null
            val type = AddressType.fromWire(a.optString("type")) ?: return@mapNotNull null
            ProfileAddress(type, a.optString("url").takeIf { it.isNotEmpty() } ?: return@mapNotNull null)
        }
        if (addresses.isEmpty()) return null
        return ServerProfile(
            id = o.optString("id").takeIf { it.isNotEmpty() } ?: return null,
            name = o.optString("name"),
            addresses = addresses,
            lastUsedUrl = if (o.isNull("lastUsedUrl")) null else o.optString("lastUsedUrl"),
        )
    }

    private companion object {
        const val KEY_LIST = "list"
        const val KEY_ACTIVE = "active"
    }
}
