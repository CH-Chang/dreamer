package app.dreamer.engraving

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PaceTest {
    private fun isSlow(gaps: List<Long>): Boolean {
        val meter = PaceMeter()
        var now = 1L
        meter.isSlowAfter(now)
        return gaps.map { gap ->
            now += gap
            meter.isSlowAfter(now)
        }.any { it }
    }

    @Test
    fun `smooth drawing is not slow`() = assertFalse(isSlow(List(400) { 16L }))

    @Test
    fun `mostly late frames are slow`() = assertTrue(isSlow(List(60) { if (it % 3 == 0) 16L else 60L }))

    @Test
    fun `a pause or a few long frames say nothing`() {
        assertFalse(isSlow(List(200) { 16L } + 6000L + List(200) { 16L }))
        assertFalse(isSlow(List(4) { 600L }))
    }
}
