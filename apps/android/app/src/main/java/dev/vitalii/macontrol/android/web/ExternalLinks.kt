package dev.vitalii.macontrol.android.web

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.core.net.toUri

/** Opens http(s) links in the system browser; anything else is refused. */
object ExternalLinks {

    fun isHttp(url: String): Boolean {
        val scheme = url.toUri().scheme?.lowercase() ?: return false
        return scheme == "http" || scheme == "https"
    }

    fun open(context: Context, url: String): Boolean {
        if (!isHttp(url)) return false
        return try {
            context.startActivity(Intent(Intent.ACTION_VIEW, url.toUri()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            true
        } catch (_: ActivityNotFoundException) {
            false
        }
    }
}
