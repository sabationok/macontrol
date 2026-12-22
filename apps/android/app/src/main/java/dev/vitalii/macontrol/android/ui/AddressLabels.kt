package dev.vitalii.macontrol.android.ui

import android.content.Context
import dev.vitalii.macontrol.android.R
import dev.vitalii.macontrol.android.data.AddressType

/** Owner-facing names of the address types. */
internal object AddressLabels {

    fun of(context: Context, type: AddressType): String = context.getString(
        when (type) {
            AddressType.LAN -> R.string.type_lan
            AddressType.PRIVATE -> R.string.type_private
            AddressType.TUNNEL -> R.string.type_tunnel
            AddressType.LOCAL -> R.string.type_local
        },
    )

    /** "Wi-Fi, Tailscale і тунель". */
    fun list(context: Context, types: List<AddressType>): String {
        val names = types.map { of(context, it) }
        if (names.size < 2) return names.joinToString()
        return names.dropLast(1).joinToString(", ") + " " + context.getString(R.string.list_and) + " " + names.last()
    }
}
