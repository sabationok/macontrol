package dev.vitalii.macontrol.android.ui

import android.content.Context
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.LinearLayout
import dev.vitalii.macontrol.android.R
import dev.vitalii.macontrol.android.data.AddressType

/** The native start screen: shown at launch and while the page loads. */
class SplashView(context: Context) : FrameLayout(context) {

    private val status = context.label("", 14f, R.color.muted).apply { gravity = Gravity.CENTER }

    init {
        isClickable = true // eats touches so the WebView below is not tapped through it
        background = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(context.getColor(R.color.splash_center), context.getColor(R.color.splash_edge)),
        ).apply { gradientType = GradientDrawable.RADIAL_GRADIENT; gradientRadius = context.dp(420).toFloat(); setGradientCenter(0.5f, 0.42f) }

        val centre = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            addView(context.appMark(96, 44f, grey = false))
            addView(context.label(context.getString(R.string.brand), 22f, bold = true).apply { setPadding(0, context.dp(18), 0, 0) })
        }
        addView(centre, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT, Gravity.CENTER).apply { bottomMargin = context.dp(40) })

        val bottom = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(context.dp(24), 0, context.dp(24), context.dp(36))
            addView(ProgressLine(context), LinearLayout.LayoutParams(context.dp(120), context.dp(3)))
            addView(status, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = context.dp(14) })
        }
        addView(bottom, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))
        SystemBars.padForInsets(this)
    }

    fun setTarget(profileName: String, type: AddressType) {
        status.text = context.getString(R.string.splash_connecting, profileName, AddressLabels.of(context, type))
    }
}
