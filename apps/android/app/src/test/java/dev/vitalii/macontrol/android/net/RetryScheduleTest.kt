package dev.vitalii.macontrol.android.net

import org.junit.Assert.assertEquals
import org.junit.Test

class RetryScheduleTest {
    @Test fun backoff() {
        assertEquals(listOf(3, 5, 10, 15, 15, 15), (0..5).map { RetrySchedule.delaySeconds(it) })
    }

    @Test fun negativeIsFirst() = assertEquals(3, RetrySchedule.delaySeconds(-1))
}
