package dev.vitalii.macontrol.android.ui

import android.content.Context
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import dev.vitalii.macontrol.android.R

internal fun Context.dp(value: Int): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

internal fun Context.roundedFill(colorRes: Int, radiusDp: Int) = GradientDrawable().apply {
    setColor(getColor(colorRes))
    cornerRadius = dp(radiusDp).toFloat()
}

internal fun Context.label(text: CharSequence, sizeSp: Float, colorRes: Int = R.color.text, bold: Boolean = false) =
    TextView(this).apply {
        this.text = text
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
        setTextColor(getColor(colorRes))
        if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
    }

/** A full-width button for the bottom of a screen, under the thumb; 52 dp tall. */
internal fun Context.bottomButton(text: CharSequence, primary: Boolean, onClick: () -> Unit) = Button(this).apply {
    this.text = text
    isAllCaps = false
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
    setTextColor(getColor(R.color.text))
    background = roundedFill(if (primary) R.color.button_primary else R.color.button, 12)
    stateListAnimator = null
    minHeight = dp(52)
    minimumHeight = dp(52)
    setOnClickListener { onClick() }
    layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(52)).apply {
        topMargin = dp(10)
    }
}

/** The "M" app mark: green on the splash, grey on the offline screen. */
internal fun Context.appMark(sizeDp: Int, textSp: Float, grey: Boolean) = TextView(this).apply {
    text = "M"
    gravity = Gravity.CENTER
    setTextSize(TypedValue.COMPLEX_UNIT_SP, textSp)
    setTypeface(typeface, android.graphics.Typeface.BOLD)
    setTextColor(getColor(if (grey) R.color.mark_grey_text else R.color.text))
    background = if (grey) {
        roundedFill(R.color.mark_grey, sizeDp / 4)
    } else {
        GradientDrawable(
            GradientDrawable.Orientation.TL_BR,
            intArrayOf(getColor(R.color.ok), getColor(R.color.ok_dark)),
        ).apply { cornerRadius = dp(sizeDp / 4).toFloat() }
    }
    layoutParams = LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp))
}

internal fun View.show(visible: Boolean) {
    visibility = if (visible) View.VISIBLE else View.GONE
}
