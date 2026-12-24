package dev.vitalii.macontrol.android.web

import android.net.Uri
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import dev.vitalii.macontrol.android.data.ServerAddress
import org.json.JSONArray

/** What the page may ask the shell for. */
interface BridgeCallbacks {
    fun onPageReady()
    fun onOpenLink(url: String): Boolean
    fun onClose()
}

/** The one origin-restricted channel of the page to the shell (`__mcBridge`). */
class BridgeHost(private val callbacks: BridgeCallbacks) : WebViewCompat.WebMessageListener {

    /** The exact origin the page must come from; set by the installer for each address. */
    @Volatile
    var origin: String? = null

    private val dispatcher = BridgeDispatcher(
        mapOf(
            "ready" to { _: JSONArray -> callbacks.onPageReady(); null },
            "openLink" to { args: JSONArray ->
                val url = args.optString(0)
                require(ExternalLinks.isHttp(url)) { "http_only" }
                callbacks.onOpenLink(url)
            },
            "close" to { _: JSONArray -> callbacks.onClose(); null },
            // No plugins yet; they are additive and listed here by id and version.
            "plugins" to { _: JSONArray -> JSONArray() },
        ),
    )

    override fun onPostMessage(
        view: WebView,
        message: WebMessageCompat,
        sourceOrigin: Uri,
        isMainFrame: Boolean,
        replyProxy: JavaScriptReplyProxy,
    ) {
        if (!isMainFrame) return
        val expected = origin ?: return
        if (ServerAddress.originOf(sourceOrigin.toString()) != expected) return
        val data = message.data ?: return
        dispatcher.handle(data)?.let(replyProxy::postMessage)
    }
}
