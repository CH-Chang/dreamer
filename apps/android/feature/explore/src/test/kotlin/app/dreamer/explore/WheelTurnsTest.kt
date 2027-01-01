package app.dreamer.explore

import org.junit.Assert.assertEquals
import org.junit.Test

class WheelTurnsTest {
    private val turns = WheelTurns()

    @Test
    fun `a long gesture moves one dream`() =
        assertEquals(listOf(1) + List(49) { 0 }, List(50) { turns.turn(20f, 16L * it) })

    @Test
    fun `small steps add up`() = assertEquals(listOf(0, 0, -1), List(3) { turns.turn(-4f, 16L * it) })

    @Test
    fun `a pause or a fresh swipe starts again`() {
        assertEquals(1, turns.turn(64f, 0))
        assertEquals(0, turns.turn(64f, 300))
        assertEquals(1, turns.turn(64f, 1000))
        for (at in 1016L..1700L step 16) turns.turn(5f, at)
        assertEquals(1, turns.turn(64f, 1716))
    }
}
