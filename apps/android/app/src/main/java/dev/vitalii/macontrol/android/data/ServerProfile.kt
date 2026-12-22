package dev.vitalii.macontrol.android.data

/** A stored server: a name, the addresses it can be reached at and the one that worked last. */
data class ServerProfile(
    val id: String,
    val name: String,
    val addresses: List<ProfileAddress>,
    val lastUsedUrl: String? = null,
) {
    /** Addresses in the order to try: the last used first, the rest as stored. */
    fun orderedAddresses(): List<ProfileAddress> {
        val last = addresses.firstOrNull { it.url == lastUsedUrl } ?: return addresses
        return listOf(last) + addresses.filter { it !== last }
    }

    /** The address types of this profile without repeats, in try order. */
    fun types(): List<AddressType> = orderedAddresses().map { it.type }.distinct()
}
