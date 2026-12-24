package dev.vitalii.macontrol.android.data

import org.junit.Assert.assertEquals
import org.junit.Test

class ServerProfileTest {
    private val lan = ProfileAddress(AddressType.LAN, "http://a:1")
    private val tunnel = ProfileAddress(AddressType.TUNNEL, "https://t")
    private val priv = ProfileAddress(AddressType.PRIVATE, "http://p:1")

    @Test fun storedOrderWithoutLastUsed() =
        assertEquals(listOf(lan, tunnel, priv), ServerProfile("1", "Mac", listOf(lan, tunnel, priv)).orderedAddresses())

    @Test fun lastUsedGoesFirst() =
        assertEquals(listOf(tunnel, lan, priv), ServerProfile("1", "Mac", listOf(lan, tunnel, priv), tunnel.url).orderedAddresses())

    @Test fun unknownLastUsedChangesNothing() =
        assertEquals(listOf(lan, tunnel), ServerProfile("1", "Mac", listOf(lan, tunnel), "http://gone").orderedAddresses())

    @Test fun typesAreDistinctInTryOrder() =
        assertEquals(
            listOf(AddressType.TUNNEL, AddressType.LAN),
            ServerProfile("1", "Mac", listOf(lan, tunnel, lan.copy(url = "http://b:1")), tunnel.url).types(),
        )
}
