package dev.vitalii.macontrol.android.web

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Wire format of the bridge: request `{ id, method, args }` -> reply `{ id, ok: true, result } | { id, ok: false, error }`.
 * The methods are a map, so a new one is one more entry; an unknown one is an `ok: false` answer, never silence.
 */
class BridgeDispatcher(private val methods: Map<String, (JSONArray) -> Any?>) {

    /** The reply text, or null when the request has no id to answer to. */
    fun handle(raw: String): String? {
        val request = try {
            JSONObject(raw)
        } catch (_: JSONException) {
            return null
        }
        if (!request.has("id")) return null
        val reply = JSONObject().put("id", request.get("id"))
        val method = methods[request.optString("method")]
        if (method == null) return reply.put("ok", false).put("error", "unknown_method").toString()
        return try {
            val result = method(request.optJSONArray("args") ?: JSONArray())
            reply.put("ok", true).put("result", result ?: JSONObject.NULL).toString()
        } catch (e: IllegalArgumentException) {
            reply.put("ok", false).put("error", e.message ?: "bad_arguments").toString()
        }
    }
}
