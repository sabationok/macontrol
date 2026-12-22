package dev.vitalii.macontrol.android.net

/** Seconds to wait before the next try of an unreachable server: 3, 5, 10, then every 15. */
object RetrySchedule {
    private val STEPS = intArrayOf(3, 5, 10)
    private const val STEADY = 15

    /** [retry] counts from 0 for the first wait after a failure. */
    fun delaySeconds(retry: Int): Int = STEPS.getOrElse(retry.coerceAtLeast(0)) { STEADY }
}
