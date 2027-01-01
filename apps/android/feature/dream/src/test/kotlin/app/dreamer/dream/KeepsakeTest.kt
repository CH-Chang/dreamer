package app.dreamer.dream

import app.dreamer.data.Dream
import app.dreamer.data.DreamKind
import app.dreamer.data.Visibility
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

private fun dream(description: String, id: String = "1") = Dream(
    id = id,
    date = "2026-01-02",
    kind = DreamKind.Night,
    title = "",
    description = description,
    visibility = Visibility.Private,
    isMine = true,
)

class KeepsakeTest {
    @Test
    fun `leaves a thing that fits the dream`() {
        assertEquals("sea", keepsakeFor(dream("我走到海邊"))?.omen)
        assertNull(keepsakeFor(dream("什麼也沒有")))
    }

    @Test
    fun `leaves nothing after a heavy dream`() {
        assertNull(keepsakeFor(dream("海邊有人溺水")))
        assertNull(keepsakeFor(dream("在海上被追趕")))
    }

    @Test
    fun `always chooses the same thing`() {
        val sea = dream("一片海", id = "some dream")
        assertNotNull(keepsakeFor(sea))
        assertEquals(keepsakeFor(sea), keepsakeFor(sea, keepsakes.reversed()))
    }

    @Test
    fun `finds words between other signs`() {
        assertEquals(listOf("cat"), findOmens("A cat, asleep"))
        assertEquals(emptyList<String>(), findOmens("category"))
    }
}
