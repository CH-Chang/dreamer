package app.dreamer.dream

import org.junit.Assert.assertEquals
import org.junit.Test

class PostcardTest {
    @Test
    fun `turns with an upright comic`() {
        assertEquals(CardLayout(1748, 1181, 150), layoutOf(CardShape.Postcard, isUpright = false))
        assertEquals(CardLayout(1181, 1748, 150), layoutOf(CardShape.Postcard, isUpright = true))
        assertEquals(CardLayout(945, 1417, 300), layoutOf(CardShape.Bookplate, isUpright = true))
    }

    @Test
    fun `centres a comic in its box`() {
        val frame = layoutOf(CardShape.Postcard, isUpright = false).fit(100, 100)
        assertEquals(891f, frame.height, 0.01f)
        assertEquals((1748 - 891) / 2f, frame.left, 0.01f)
        assertEquals(70f, frame.top, 0.01f)
    }

    @Test
    fun `writes the day short`() = assertEquals("2026.1.2", cardDay("2026-01-02"))
}
