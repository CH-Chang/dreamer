package app.dreamer.diary

import java.time.LocalDate
import java.time.YearMonth
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class DaysTest {
    private val today = LocalDate.of(2027, 1, 1)
    private val days = Days.starting(today)

    @Test
    fun `another month starts on its first day and this one on today`() {
        val former = days.move(-1)
        assertEquals(YearMonth.of(2026, 12), former.month)
        assertEquals(LocalDate.of(2026, 12, 1), former.selected)
        assertEquals(today, former.move(1).selected)
        assertFalse(days.canMoveOn)
    }

    @Test
    fun `midnight moves the calendar only when today was chosen`() {
        val tomorrow = today.plusDays(1)
        assertEquals(tomorrow, days.follow(tomorrow).selected)
        val former = days.move(-1)
        assertEquals(former.copy(today = tomorrow), former.follow(tomorrow))
    }

    @Test
    fun `lunar days have their own names`() {
        assertEquals("農曆正月初一", lunarName(1, false, 1))
        assertEquals("農曆閏六月廿三", lunarName(6, true, 23))
        assertEquals("農曆十二月三十", lunarName(12, false, 30))
        assertEquals("農曆十一月十五", lunarName(11, false, 15))
    }
}
