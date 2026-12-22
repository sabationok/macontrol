package dev.vitalii.macontrol.android.web

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.webkit.ServiceWorkerControllerCompat
import androidx.webkit.WebViewFeature
import dev.vitalii.macontrol.android.BuildConfig
import dev.vitalii.macontrol.android.R

/** Builds the Web UI WebView with everything the page does not need switched off. */
internal object WebViewFactory {

    /** Null when the system WebView is missing or being updated; the caller shows an error instead. */
    fun create(context: Context): WebView? {
        val web = try {
            WebView(context)
        } catch (_: RuntimeException) {
            return null
        }
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        harden(web.settings)
        // The page (and the bridge script) reads the shell and its version from here.
        web.settings.userAgentString = web.settings.userAgentString + " MaControlAndroid/" + BuildConfig.VERSION_NAME
        hardenServiceWorkers()
        web.setBackgroundColor(context.getColor(R.color.bg))
        return web
    }

    // The Web UI is a JS app that keeps its state in localStorage; both are required.
    @SuppressLint("SetJavaScriptEnabled")
    @Suppress("DEPRECATION")
    private fun harden(s: WebSettings) {
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.allowFileAccess = false
        s.allowContentAccess = false
        s.allowFileAccessFromFileURLs = false
        s.allowUniversalAccessFromFileURLs = false
        // The server is plain http on a LAN by design; an https page may still not load http parts.
        s.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        s.javaScriptCanOpenWindowsAutomatically = false
        s.setSupportMultipleWindows(false)
        s.setGeolocationEnabled(false)
        s.saveFormData = false
        s.safeBrowsingEnabled = true
    }

    private fun hardenServiceWorkers() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE)) return
        val settings = ServiceWorkerControllerCompat.getInstance().serviceWorkerWebSettings
        if (WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_FILE_ACCESS)) settings.allowFileAccess = false
        if (WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_CONTENT_ACCESS)) settings.allowContentAccess = false
    }
}
