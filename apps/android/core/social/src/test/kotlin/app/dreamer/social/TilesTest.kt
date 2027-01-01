package app.dreamer.social

import app.dreamer.data.ArtworkKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TilesTest {
    @Test
    fun `tall and wide tiles leave no hole`() {
        val covers = List(40) { if (it % 3 == 0) ArtworkKind.Comic else ArtworkKind.Video }
        val taken = arrange(covers, 3).flatMap { cell ->
            listOfNotNull(
                cell.row to cell.column,
                (cell.row + 1 to cell.column).takeIf { cell.isTall },
                (cell.row to cell.column + 1).takeIf { cell.isWide },
            )
        }
        assertEquals(taken.size, taken.toSet().size)
        assertTrue(taken.all { (_, column) -> column < 3 })
        val last = taken.maxOf { it.first } - 1
        assertTrue((0 until last).all { row -> (0..2).all { row to it in taken } })
    }

    @Test
    fun `tiles without a picture stay small`() {
        assertFalse(arrange(List(9) { null }, 3).any { it.isTall || it.isWide })
    }

    @Test
    fun `only tiles in sight are laid out`() {
        val wall = Arrangement(arrange(List(300) { null }, 3), 3, 316, 8, 0)
        assertEquals(0 until 6, wall.within(0, 200))
        assertTrue(wall.within(2000, 2200).first >= 50)
    }

    @Test
    fun `an ad stands between two dreams`() {
        val ad = Ad("s", "t", "x", "a", "h")
        val woven = List(12) { it }.weave(feedRhythm, { ad.takeIf { _ -> it == 0 } }, { "$it" }) { slot, _ -> "ad$slot" }
        assertEquals("ad0", woven[3])
        assertEquals(13, woven.size)
        assertEquals(listOf("0", "1", "2"), List(3) { it }.weave(feedRhythm, { ad }, { "$it" }) { _, _ -> "ad" })
    }
}
