package app.dreamer.engraving

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

class SeedTest {
    @Test
    fun `chance matches the web prints`() {
        val random = seeded(7)
        assertEquals(23380156, hashOf("夢貘🌙"))
        assertEquals(0.011704753153026104, random(), 0.0)
        assertEquals(0.06195825757458806, random(), 0.0)
    }

    @Test
    fun `the lit side turns from right to left`() {
        assertEquals("M0 -9.0A9.0 9.0 0 0 1 0 9.0A2.78 9.0 0 0 1 0 -9.0Z", litPath(0.3, 9.0))
        assertEquals("M0 -9.0A9.0 9.0 0 0 0 0 9.0A2.78 9.0 0 0 1 0 -9.0Z", litPath(0.8, 9.0))
    }

    @Test
    fun `a new year starts with a waning moon`() {
        assertEquals("下弦月", phaseName(phaseOf(LocalDate.of(2027, 1, 1))))
    }

    @Test
    fun `a cover follows the words of the dream`() {
        assertEquals(CoverKind.Sea, coverOf("在海裡游泳", "", "1"))
        assertEquals(CoverKind.Flight, coverOf("", "I was flying", "1"))
    }
}
