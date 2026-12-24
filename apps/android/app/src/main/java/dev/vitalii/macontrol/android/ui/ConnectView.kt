package dev.vitalii.macontrol.android.ui

import android.content.Context
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import dev.vitalii.macontrol.android.R
import dev.vitalii.macontrol.android.data.ServerProfile

/** First screen with no stored connection, and the place to switch: saved servers above the two ways to add one. */
class ConnectView(
    context: Context,
    private val onPick: (ServerProfile) -> Unit,
    private val onForget: (ServerProfile) -> Unit,
    onPaste: () -> Unit,
    onType: () -> Unit,
) : FrameLayout(context) {

    private val list = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }

    init {
        isClickable = true
        setBackgroundColor(context.getColor(R.color.bg))

        val head = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(context.dp(28), context.dp(48), context.dp(28), context.dp(16))
            addView(context.appMark(72, 30f, grey = false))
            addView(context.label(context.getString(R.string.brand), 24f, bold = true).apply { setPadding(0, context.dp(16), 0, context.dp(8)) })
            addView(context.label(context.getString(R.string.connect_hint), 14f, R.color.muted).apply { gravity = Gravity.CENTER })
        }
        val scroll = ScrollView(context).apply {
            isFillViewport = false
            addView(
                LinearLayout(context).apply {
                    orientation = LinearLayout.VERTICAL
                    addView(head)
                    addView(list, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                        marginStart = context.dp(20); marginEnd = context.dp(20)
                    })
                },
            )
        }
        addView(scroll, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT).apply { bottomMargin = context.dp(150) })

        val buttons = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(context.dp(20), 0, context.dp(20), context.dp(20))
            // TODO(android-piece2): camera QR button goes here, as the first of the three ways in.
            addView(context.bottomButton(context.getString(R.string.connect_paste), primary = true) { onPaste() })
            addView(context.bottomButton(context.getString(R.string.connect_type), primary = false) { onType() })
        }
        addView(buttons, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))
        SystemBars.padForInsets(this)
    }

    fun setProfiles(profiles: List<ServerProfile>) {
        list.removeAllViews()
        profiles.forEach { list.addView(row(it)) }
    }

    private fun row(profile: ServerProfile): View = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        minimumHeight = context.dp(56)
        gravity = Gravity.CENTER_VERTICAL
        setPadding(context.dp(16), context.dp(10), context.dp(16), context.dp(10))
        background = context.roundedFill(R.color.card, 12)
        addView(context.label(profile.name, 16f, bold = true))
        addView(context.label(context.getString(R.string.profile_sub, profile.addresses.first().url, AddressLabels.list(context, profile.types())), 13f, R.color.muted))
        setOnClickListener { onPick(profile) }
        setOnLongClickListener { onForget(profile); true }
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { bottomMargin = context.dp(8) }
    }
}
