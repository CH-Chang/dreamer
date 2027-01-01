package app.dreamer.ui

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MotionTest {
    private val size = Size(300f, 400f)

    @Test
    fun `ink reaches the farthest corner from wherever it starts`() {
        val solid = reachFrom(Offset.Zero, Size(300f, 400f)) / 500f
        assertTrue(solid > 1f)
        assertEquals(reachFrom(Offset.Zero, size), reachFrom(Offset(300f, 400f), size), 0.01f)
        assertTrue(reachFrom(Offset(150f, 200f), size) < reachFrom(Offset.Zero, size))
        assertTrue(reachFrom(Offset.Zero, size, 12f) > reachFrom(Offset.Zero, size))
    }

    @Test
    fun `ink starts small and ends at its reach`() {
        assertTrue(radiusAt(100f, 0f) in 1f..20f)
        assertEquals(100f, radiusAt(100f, 1f), 0.001f)
    }

    @Test
    fun `a sheet falls when it is flung or pulled far enough`() {
        assertTrue(fallsShut(10f, 1000f, 900f, 700f))
        assertTrue(fallsShut(500f, 1000f, 0f, 700f))
        assertFalse(fallsShut(300f, 1000f, 0f, 700f))
        assertFalse(fallsShut(500f, 1000f, -900f, 700f))
    }

    @Test
    fun `a pull grows stiffer until it stops`() {
        assertTrue(slackAt(0f, 100f) > slackAt(50f, 100f))
        assertEquals(0f, slackAt(100f, 100f), 0f)
        assertEquals(0f, slackAt(150f, 100f), 0f)
    }
}
