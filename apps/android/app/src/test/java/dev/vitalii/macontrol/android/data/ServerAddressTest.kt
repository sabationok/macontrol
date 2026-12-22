package dev.vitalii.macontrol.android.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ServerAddressTest {
    private fun ok(input: String) = (ServerAddress.parse(input) as ServerAddress.Parsed.Ok).address

    @Test fun bareHostPortGetsHttp() = assertEquals("http://192.168.1.20:3000", ok("192.168.1.20:3000").url)

    @Test fun pathQueryAndFragmentAreDropped() =
        assertEquals("https://mac.local:8443", ok("https://Mac.Local:8443/pair?x=1#frag").url)

    @Test fun defaultPortIsDropped() {
        assertEquals("http://mac", ok("http://mac:80").url)
        assertEquals("https://mac", ok("https://mac:443/").url)
    }

    @Test fun badInputIsRejected() {
        assertEquals(ServerAddress.Parsed.Error.EMPTY, ServerAddress.parse("  "))
        assertEquals(ServerAddress.Parsed.Error.SCHEME, ServerAddress.parse("ftp://mac"))
        assertEquals(ServerAddress.Parsed.Error.NO_HOST, ServerAddress.parse("http://user:pw@mac"))
    }

    @Test fun originMatchIsExact() {
        val a = ok("http://192.168.1.20:3000")
        assertTrue(a.isSameOrigin("http://192.168.1.20:3000/some/page?q=1"))
        assertFalse(a.isSameOrigin("https://192.168.1.20:3000"))
        assertFalse(a.isSameOrigin("http://192.168.1.20:3001"))
        assertFalse(a.isSameOrigin("http://192.168.1.21:3000"))
        assertFalse(a.isSameOrigin("http://sub.192.168.1.20:3000"))
        assertFalse(a.isSameOrigin("javascript:alert(1)"))
        assertFalse(a.isSameOrigin(null))
    }

    @Test fun defaultPortEqualsExplicit() {
        assertEquals(ServerAddress.originOf("http://mac"), ServerAddress.originOf("http://mac:80/x"))
        assertNull(ServerAddress.originOf("file:///etc/passwd"))
    }

    @Test fun typeGuess() {
        assertEquals(AddressType.LOCAL, AddressType.guess("localhost"))
        assertEquals(AddressType.PRIVATE, AddressType.guess("100.101.2.3"))
        assertEquals(AddressType.PRIVATE, AddressType.guess("mac.tail1234.ts.net"))
        assertEquals(AddressType.LAN, AddressType.guess("192.168.1.20"))
        assertEquals(AddressType.LAN, AddressType.guess("100.10.2.3"))
    }
}
