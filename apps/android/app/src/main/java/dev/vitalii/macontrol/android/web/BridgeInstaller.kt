package dev.vitalii.macontrol.android.web

import android.content.Context
import android.webkit.WebView
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import dev.vitalii.macontrol.android.data.ServerAddress

/**
 * Puts the bridge into the WebView for one origin: the listener `__mcBridge` and the static script `assets/bridge.js`
 * (at document start; after the page load when that is unsupported). Never `addJavascriptInterface`.
 */
class BridgeInstaller(context: Context, private val web: WebView, private val host: BridgeHost) {

    private val script: String = context.assets.open(ASSET).bufferedReader().use { it.readText() }
    private val hasListener = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
    private val hasDocumentStart = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)

    private var installedOrigin: String? = null
    private var startScript: ScriptHandler? = null

    /** False on a WebView too old for a safe channel: no bridge at all, the caller warns once. */
    val available: Boolean get() = hasListener

    /** Call before every load of [address]; a changed origin replaces the old registration. */
    fun install(address: ServerAddress) {
        if (!hasListener || installedOrigin == address.origin) return
        uninstall()
        host.origin = address.origin
        // The listener and the script match the page by origin as the page writes it (no default port).
        val rule = setOf(address.url)
        WebViewCompat.addWebMessageListener(web, LISTENER, rule, host)
        if (hasDocumentStart) startScript = WebViewCompat.addDocumentStartJavaScript(web, script, rule)
        installedOrigin = address.origin
    }

    /** The fallback for a WebView without document-start scripts: an idempotent inject after the load. */
    fun onPageFinished(url: String?) {
        if (!hasListener || hasDocumentStart) return
        if (ServerAddress.originOf(url ?: return) != installedOrigin) return
        web.evaluateJavascript("$script\n;window.dispatchEvent(new Event('macontrolready'));", null)
    }

    private fun uninstall() {
        startScript?.remove()
        startScript = null
        if (installedOrigin != null) WebViewCompat.removeWebMessageListener(web, LISTENER)
        installedOrigin = null
        host.origin = null
    }

    private companion object {
        const val ASSET = "bridge.js"
        const val LISTENER = "__mcBridge"
    }
}
