package dev.vitalii.macontrol.android.web

import android.graphics.Bitmap
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.webkit.WebResourceErrorCompat
import androidx.webkit.WebViewClientCompat
import dev.vitalii.macontrol.android.data.ServerAddress

/** Keeps navigation on the chosen origin and reports main-frame results to the connection flow. */
internal class ShellWebViewClient(
    private val currentOrigin: () -> String?,
    private val installer: BridgeInstaller,
    private val callbacks: Callbacks,
) : WebViewClientCompat() {

    interface Callbacks {
        fun onPageFinished()
        fun onMainFrameError()
        fun onExternalUrl(url: String)
        fun onRendererGone()
    }

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        val url = request.url.toString()
        if (ServerAddress.originOf(url) == currentOrigin()) return false
        // Other http(s) goes to the system browser, any other scheme is refused.
        if (request.isForMainFrame && ExternalLinks.isHttp(url)) callbacks.onExternalUrl(url)
        return true
    }

    override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) = Unit

    override fun onPageFinished(view: WebView, url: String?) {
        installer.onPageFinished(url)
        callbacks.onPageFinished()
    }

    // Sub-resource errors are the page's business; only the document counts.
    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceErrorCompat) {
        if (request.isForMainFrame) callbacks.onMainFrameError()
    }

    override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
        if (request.isForMainFrame && errorResponse.statusCode >= 500) callbacks.onMainFrameError()
    }

    // Without this, a crashed or killed renderer takes the whole app down.
    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
        callbacks.onRendererGone()
        return true
    }
}
