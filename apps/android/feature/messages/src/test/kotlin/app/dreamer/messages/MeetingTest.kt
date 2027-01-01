package app.dreamer.messages

import app.dreamer.data.Message
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MeetingTest {
    private fun message(id: String, day: Int) =
        Message(id = id, clientId = "c$id", text = id, isMine = true, createdAt = "2026-03-${day}T04:00:00.000Z")

    @Test
    fun `puts each day above its first message`() {
        val messages = listOf(message("3", 11), message("2", 10), message("1", 10))
        val expected = listOf(
            Entry.Said(messages[0]),
            Entry.Day(LocalDate.of(2026, 3, 11)),
            Entry.Said(messages[1]),
            Entry.Said(messages[2]),
            Entry.Day(LocalDate.of(2026, 3, 10)),
        )
        assertEquals(expected, entriesOf(messages, emptyList(), "mei"))
    }

    @Test
    fun `mixes the topics of shared omens with general ones`() {
        val first = topicsFor(listOf("sea"), 0)
        assertEquals("你夢見海的時候，是什麼感覺？", first[0])
        assertEquals("你第一次夢見海是什麼時候？", first[2])
        assertEquals(6, (first + topicsFor(listOf("sea"), 1)).distinct().size)
    }

    @Test
    fun `offers topics without any shared omen`() = assertEquals(3, topicsFor(emptyList(), 5).distinct().size)

    @Test
    fun `draws the same stars for the same seed inside the sky`() {
        val stars = starsOf("夢友")
        assertEquals(stars, starsOf("夢友"))
        assertEquals(12, stars.size)
        assertTrue(stars.all { it.at.x in 0f..200f && it.at.y in 9f..47f })
    }
}
