package dev.vitalii.macontrol.android.ui

import android.os.Handler
import android.os.Looper
import dev.vitalii.macontrol.android.data.AddressType
import dev.vitalii.macontrol.android.data.ProfileAddress
import dev.vitalii.macontrol.android.data.ProfileRepository
import dev.vitalii.macontrol.android.data.ServerProfile
import dev.vitalii.macontrol.android.net.AddressProber
import dev.vitalii.macontrol.android.net.RetrySchedule
import java.util.concurrent.Executors

/** What the flow shows and does; implemented by the activity. */
interface FlowView {
    fun showSplash(profileName: String, type: AddressType)
    fun hideSplash()
    fun showOffline(tried: List<AddressType>, secondsLeft: Int)
    fun setOfflineCountdown(secondsLeft: Int)
    fun loadPage(address: ProfileAddress)
}

/**
 * Splash and offline logic for one profile: pick an address, load it, drop the splash on the page's `ready()`
 * (or 700 ms after the last load, or at the hard maximum), and retry with backoff when nothing answers.
 */
class ConnectionFlow(
    private val repo: ProfileRepository,
    private val prober: AddressProber,
    private val view: FlowView,
) {
    enum class State { IDLE, LOADING, OFFLINE, ONLINE }

    var state = State.IDLE
        private set

    private val handler = Handler(Looper.getMainLooper())
    private val executor = Executors.newSingleThreadExecutor()
    private var profile: ServerProfile? = null
    private var attempt = 0
    private var retries = 0
    private var secondsLeft = 0

    private val hardMax = Runnable { dismissSplash() }
    private val afterLoad = Runnable { dismissSplash() }
    private val tick = object : Runnable {
        override fun run() {
            secondsLeft--
            if (secondsLeft <= 0) {
                begin()
            } else {
                view.setOfflineCountdown(secondsLeft)
                handler.postDelayed(this, 1000)
            }
        }
    }

    fun start(target: ServerProfile) {
        profile = target
        retries = 0
        begin()
    }

    fun stop() {
        attempt++
        cancelTimers()
        state = State.IDLE
        profile = null
    }

    fun retryNow() {
        if (profile != null) begin()
    }

    /** The OS says a network is there: an unreachable server is tried at once. */
    fun onNetworkAvailable() {
        if (state == State.OFFLINE) retryNow()
    }

    /** The page called `ready()`. */
    fun onPageReady() {
        if (state == State.LOADING) dismissSplash()
    }

    /** A main-frame load finished; a page that never calls `ready()` loses the splash shortly after. */
    fun onPageFinished() {
        if (state != State.LOADING) return
        handler.removeCallbacks(afterLoad)
        handler.postDelayed(afterLoad, AFTER_LOAD_MS)
    }

    fun onMainFrameError() {
        if (state == State.OFFLINE || state == State.IDLE) return
        goOffline()
    }

    /** The app went to the background: stop the clocks, keep the state. */
    fun pause() {
        handler.removeCallbacks(tick)
        handler.removeCallbacks(hardMax)
        handler.removeCallbacks(afterLoad)
    }

    fun resume() {
        when (state) {
            State.OFFLINE -> retryNow()
            State.LOADING -> handler.postDelayed(hardMax, HARD_MAX_MS)
            else -> Unit
        }
    }

    private fun begin() {
        val stored = profile ?: return
        val current = repo.find(stored.id) ?: stored
        profile = current
        cancelTimers()
        val id = ++attempt
        state = State.LOADING
        view.showSplash(current.name, current.orderedAddresses().first().type)
        handler.postDelayed(hardMax, HARD_MAX_MS)
        executor.execute {
            val result = prober.pick(current)
            handler.post { if (id == attempt) onPicked(current, result) }
        }
    }

    private fun onPicked(current: ServerProfile, result: AddressProber.Result) {
        val address = result.address
        if (address == null) {
            goOffline()
            return
        }
        repo.markUsed(current.id, address.url)
        view.showSplash(current.name, address.type)
        view.loadPage(address)
    }

    private fun goOffline() {
        val current = profile ?: return
        cancelTimers()
        state = State.OFFLINE
        secondsLeft = RetrySchedule.delaySeconds(retries++)
        view.hideSplash()
        view.showOffline(current.types(), secondsLeft)
        handler.postDelayed(tick, 1000)
    }

    private fun dismissSplash() {
        if (state != State.LOADING) return
        cancelTimers()
        state = State.ONLINE
        view.hideSplash()
    }

    private fun cancelTimers() {
        handler.removeCallbacks(tick)
        handler.removeCallbacks(hardMax)
        handler.removeCallbacks(afterLoad)
    }

    private companion object {
        const val AFTER_LOAD_MS = 700L
        const val HARD_MAX_MS = 12_000L
    }
}
