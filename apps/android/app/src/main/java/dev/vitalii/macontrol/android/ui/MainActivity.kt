package dev.vitalii.macontrol.android.ui

import android.os.Bundle
import android.text.InputType
import android.view.ViewGroup
import android.webkit.WebView
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import android.content.ClipboardManager
import dev.vitalii.macontrol.android.R
import dev.vitalii.macontrol.android.data.AddressType
import dev.vitalii.macontrol.android.data.ConnectLink
import dev.vitalii.macontrol.android.data.ProfileAddress
import dev.vitalii.macontrol.android.data.ProfileRepository
import dev.vitalii.macontrol.android.data.ServerAddress
import dev.vitalii.macontrol.android.data.ServerProfile
import dev.vitalii.macontrol.android.net.AddressProber
import dev.vitalii.macontrol.android.net.NetworkWatcher
import dev.vitalii.macontrol.android.power.ChargingKeepOn
import dev.vitalii.macontrol.android.web.BridgeCallbacks
import dev.vitalii.macontrol.android.web.BridgeHost
import dev.vitalii.macontrol.android.web.BridgeInstaller
import dev.vitalii.macontrol.android.web.ExternalLinks
import dev.vitalii.macontrol.android.web.ShellWebViewClient
import dev.vitalii.macontrol.android.web.WebViewFactory

/** Wires the screens (connect, splash, offline, web) to the connection flow; decides nothing itself. */
class MainActivity : AppCompatActivity(), FlowView, BridgeCallbacks, ShellWebViewClient.Callbacks {

    private lateinit var repo: ProfileRepository
    private lateinit var flow: ConnectionFlow
    private lateinit var root: FrameLayout
    private lateinit var splash: SplashView
    private lateinit var offline: OfflineView
    private lateinit var connect: ConnectView
    private lateinit var network: NetworkWatcher
    private lateinit var charging: ChargingKeepOn
    private var web: WebView? = null
    private var installer: BridgeInstaller? = null
    private var currentOrigin: String? = null
    private var oldWebViewWarned = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        SystemBars.setUp(this)
        repo = ProfileRepository(this)
        flow = ConnectionFlow(repo, AddressProber(), this)
        network = NetworkWatcher(this) { flow.onNetworkAvailable() }
        charging = ChargingKeepOn(this, window)

        root = FrameLayout(this).apply { setBackgroundColor(getColor(R.color.bg)) }
        setContentView(root)
        splash = SplashView(this)
        offline = OfflineView(this, onRetry = { flow.retryNow() }, onOther = { showConnect() })
        connect = ConnectView(this, onPick = ::connectTo, onForget = ::askForget, onPaste = ::pasteLink, onType = ::typeAddress)
        listOf(connect, offline, splash).forEach { root.addView(it, match()) }
        offline.visibility = ViewGroup.GONE
        splash.visibility = ViewGroup.GONE

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    val page = web
                    when {
                        connect.visibility == ViewGroup.VISIBLE && page != null -> connect.visibility = ViewGroup.GONE
                        page != null && connect.visibility != ViewGroup.VISIBLE && page.canGoBack() -> page.goBack()
                        else -> finish()
                    }
                }
            },
        )

        val active = repo.active()
        if (active != null) connectTo(active) else showConnect()
    }

    override fun onStart() {
        super.onStart()
        network.start()
        charging.start()
        flow.resume()
    }

    override fun onStop() {
        flow.pause()
        network.stop()
        charging.stop()
        super.onStop()
    }

    override fun onDestroy() {
        flow.stop()
        web?.destroy()
        web = null
        super.onDestroy()
    }

    // ---- connect screen ----

    private fun showConnect() {
        connect.setProfiles(repo.all())
        connect.visibility = ViewGroup.VISIBLE
        connect.bringToFront()
    }

    private fun connectTo(profile: ServerProfile) {
        repo.setActive(profile.id)
        connect.visibility = ViewGroup.GONE
        flow.stop()
        flow.start(profile)
    }

    private fun pasteLink() {
        val clip = getSystemService(ClipboardManager::class.java).primaryClip
        val text = clip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)?.toString().orEmpty()
        if (text.isBlank()) return toast(R.string.connect_clipboard_empty)
        val link = ConnectLink.parse(text) ?: return toast(R.string.connect_bad_link)
        connectTo(repo.addAndActivate(link.name, link.addresses))
    }

    private fun typeAddress() {
        val input = EditText(this).apply {
            hint = getString(R.string.connect_type_hint)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setSingleLine()
        }
        AlertDialog.Builder(this)
            .setTitle(R.string.connect_type_title)
            .setView(FrameLayout(this).apply { setPadding(dp(20), dp(8), dp(20), 0); addView(input) })
            .setPositiveButton(R.string.connect_ok) { _, _ ->
                val parsed = ServerAddress.parse(input.text.toString())
                val address = (parsed as? ServerAddress.Parsed.Ok)?.address
                if (address == null) return@setPositiveButton toast(R.string.connect_bad_address)
                val type = AddressType.guess(address.host)
                connectTo(repo.addAndActivate(address.host, listOf(ProfileAddress(type, address.url))))
            }
            .setNegativeButton(R.string.connect_cancel, null)
            .show()
    }

    private fun askForget(profile: ServerProfile) {
        AlertDialog.Builder(this)
            .setTitle(getString(R.string.forget_title, profile.name))
            .setPositiveButton(R.string.forget_ok) { _, _ ->
                repo.remove(profile.id)
                connect.setProfiles(repo.all())
            }
            .setNegativeButton(R.string.connect_cancel, null)
            .show()
    }

    // ---- FlowView ----

    override fun showSplash(profileName: String, type: AddressType) {
        splash.setTarget(profileName, type)
        offline.visibility = ViewGroup.GONE
        splash.visibility = ViewGroup.VISIBLE
        splash.bringToFront()
    }

    override fun hideSplash() {
        splash.visibility = ViewGroup.GONE
    }

    override fun showOffline(tried: List<AddressType>, secondsLeft: Int) {
        offline.setTried(tried)
        offline.setCountdown(secondsLeft)
        offline.visibility = ViewGroup.VISIBLE
        offline.bringToFront()
    }

    override fun setOfflineCountdown(secondsLeft: Int) = offline.setCountdown(secondsLeft)

    override fun loadPage(address: ProfileAddress) {
        offline.visibility = ViewGroup.GONE
        val page = web ?: createWeb() ?: run {
            toast(R.string.webview_missing)
            return
        }
        val parsed = (ServerAddress.parse(address.url) as? ServerAddress.Parsed.Ok)?.address ?: return
        currentOrigin = parsed.origin
        installer?.install(parsed)
        if (installer?.available == false && !oldWebViewWarned) {
            oldWebViewWarned = true
            toast(R.string.webview_old)
        }
        page.loadUrl(parsed.url + "/")
    }

    private fun createWeb(): WebView? {
        val page = WebViewFactory.create(this) ?: return null
        val host = BridgeHost(this)
        val bridge = BridgeInstaller(this, page, host)
        installer = bridge
        page.webViewClient = ShellWebViewClient({ currentOrigin }, bridge, this)
        root.addView(page, 0, match())
        web = page
        return page
    }

    // ---- BridgeCallbacks and WebView callbacks (page -> shell) ----

    override fun onPageReady() = runOnUiThread { flow.onPageReady() }
    override fun onOpenLink(url: String): Boolean = ExternalLinks.open(this, url)
    override fun onClose() = runOnUiThread { finish() }

    override fun onPageFinished() = flow.onPageFinished()
    override fun onMainFrameError() = flow.onMainFrameError()
    override fun onExternalUrl(url: String) {
        ExternalLinks.open(this, url)
    }
    override fun onRendererGone() {
        web?.let { root.removeView(it); it.destroy() }
        web = null
        installer = null
        flow.retryNow()
    }

    private fun match() = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun toast(res: Int) = Toast.makeText(this, res, Toast.LENGTH_LONG).show()
}
