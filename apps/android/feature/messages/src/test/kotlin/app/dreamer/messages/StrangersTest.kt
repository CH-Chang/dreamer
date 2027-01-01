package app.dreamer.messages

import org.junit.Assert.assertEquals
import org.junit.Test

class StrangersTest {
    @Test
    fun `fits as many cards as the page has room for`() {
        assertEquals(1, columnsIn(200f))
        assertEquals(1, columnsIn(599f))
        assertEquals(2, columnsIn(600f))
        assertEquals(3, columnsIn(912f))
    }

    @Test
    fun `stops at a card, onward in the direction of a fling`() {
        assertEquals(0f, snapTarget(40f, 0f, 100f))
        assertEquals(100f, snapTarget(60f, 0f, 100f))
        assertEquals(100f, snapTarget(10f, 900f, 100f))
        assertEquals(100f, snapTarget(190f, -900f, 100f))
    }
}
