package dev.vitalii.macontrol.android.net

import dev.vitalii.macontrol.android.web.BridgeDispatcher
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BridgeDispatcherTest {
    private val dispatcher = BridgeDispatcher(
        mapOf(
            "echo" to { a: JSONArray -> a.optString(0) },
            "boom" to { _: JSONArray -> throw IllegalArgumentException("nope") },
        ),
    )

    @Test fun okReply() {
        val r = JSONObject(dispatcher.handle("""{"id":7,"method":"echo","args":["x"]}""")!!)
        assertEquals(7, r.getInt("id"))
        assertTrue(r.getBoolean("ok"))
        assertEquals("x", r.getString("result"))
    }

    @Test fun unknownMethodAnswersNotOk() {
        val r = JSONObject(dispatcher.handle("""{"id":1,"method":"nope"}""")!!)
        assertEquals(false, r.getBoolean("ok"))
    }

    @Test fun badArgumentsAnswerNotOk() {
        val r = JSONObject(dispatcher.handle("""{"id":2,"method":"boom"}""")!!)
        assertEquals("nope", r.getString("error"))
    }

    @Test fun garbageIsDropped() {
        assertNull(dispatcher.handle("not json"))
        assertNull(dispatcher.handle("""{"method":"echo"}"""))
    }
}
