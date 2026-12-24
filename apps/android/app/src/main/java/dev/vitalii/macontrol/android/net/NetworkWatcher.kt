package dev.vitalii.macontrol.android.net

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.os.Handler
import android.os.Looper

/** Tells when the OS reports a network (back); the callback runs on the main thread. */
class NetworkWatcher(context: Context, private val onAvailable: () -> Unit) {

    private val manager = context.getSystemService(ConnectivityManager::class.java)
    private val main = Handler(Looper.getMainLooper())
    private var registered = false

    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            main.post { onAvailable() }
        }
    }

    fun start() {
        if (registered) return
        manager.registerDefaultNetworkCallback(callback)
        registered = true
    }

    fun stop() {
        if (!registered) return
        manager.unregisterNetworkCallback(callback)
        registered = false
    }
}
