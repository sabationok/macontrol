package dev.vitalii.macontrol.android.ui

import android.content.Context
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.LinearLayout
import dev.vitalii.macontrol.android.R
import dev.vitalii.macontrol.android.data.AddressType

/** Shown when the Mac does not answer; never the WebView's own error page. */
class OfflineView(context: Context, onRetry: () -> Unit, onOther: () -> Unit) : FrameLayout(context) {

    private val tried = context.label("", 14f, R.color.muted).apply { gravity = Gravity.CENTER }
    private val countdown = context.label("", 14f, R.color.muted).apply { gravity = Gravity.CENTER }

    init {
        isClickable = true
        setBackgroundColor(context.getColor(R.color.bg))

        val centre = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(context.dp(32), 0, context.dp(32), 0)
            addView(context.appMark(72, 30f, grey = true))
            addView(context.label(context.getString(R.string.offline_title), 20f, bold = true).apply { gravity = Gravity.CENTER; setPadding(0, context.dp(20), 0, context.dp(8)) })
            addView(tried)
            addView(countdown, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = context.dp(6) })
        }
        addView(centre, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.CENTER).apply { bottomMargin = context.dp(60) })

        val buttons = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(context.dp(20), 0, context.dp(20), context.dp(20))
            addView(context.bottomButton(context.getString(R.string.offline_retry), primary = true) { onRetry() })
            addView(context.bottomButton(context.getString(R.string.offline_other), primary = false) { onOther() })
        }
        addView(buttons, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))
        SystemBars.padForInsets(this)
    }

    fun setTried(types: List<AddressType>) {
        tried.text = context.getString(R.string.offline_tried, AddressLabels.list(context, types))
    }

    fun setCountdown(seconds: Int) {
        countdown.text = context.getString(R.string.offline_next, seconds)
    }
}
