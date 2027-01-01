package app.dreamer.diary

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SlideTest {
    @Test
    fun `the month follows the finger and resists where there is no next month`() {
        assertEquals(slideFor(0.4f, true), slideFor(0.4f, false), 0f)
        assertTrue(slideFor(-0.4f, false) > slideFor(-0.4f, true))
        assertEquals(0f, slideFor(0f, false), 0f)
    }
}
