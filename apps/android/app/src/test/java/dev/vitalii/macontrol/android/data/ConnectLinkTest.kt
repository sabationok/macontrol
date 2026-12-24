package dev.vitalii.macontrol.android.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ConnectLinkTest {
    @Test fun urlGivesOneLanAddress() {
        val link = ConnectLink.parse("http://192.168.1.20:3000/devices#abc")!!
        assertEquals(listOf(ProfileAddress(AddressType.LAN, "http://192.168.1.20:3000")), link.addresses)
        assertEquals("192.168.1.20", link.name)
    }

    @Test fun surroundingSpacesAreIgnored() {
        assertEquals("https://mac.example", ConnectLink.parse("  https://mac.example/  ")!!.addresses.single().url)
    }

    @Test fun nonLinksAreRejected() {
        assertNull(ConnectLink.parse(""))
        assertNull(ConnectLink.parse("hello world"))
        assertNull(ConnectLink.parse("192.168.1.20:3000"))
        assertNull(ConnectLink.parse("ftp://192.168.1.20"))
        assertNull(ConnectLink.parse("http://a b"))
    }
}
