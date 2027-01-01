package app.dreamer.diary

import app.dreamer.data.Category
import app.dreamer.data.Dream
import app.dreamer.data.DreamKind
import app.dreamer.data.Visibility
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

private fun dream(id: String, date: String, title: String = "", text: String = "", vararg tags: String) =
    Dream(id, date, DreamKind.Night, title, description = text, tags = tags.toList(), visibility = Visibility.Private, isMine = true)

class SearchTest {
    private val dreams = listOf(
        dream("1", "2026-01-31", "海邊", "浪很大", "c1"),
        dream("2", "2026-02-01", "Forest", "樹 在說話"),
    )
    private val categories = listOf(Category("c1", "奇怪"))

    private fun find(input: String) = dreams.matching(queryOf(input), categories).map(Dream::id)

    @Test
    fun `words match the title or the text`() {
        assertEquals(listOf("1"), find("浪"))
        assertEquals(listOf("2"), find("forest"))
        assertEquals(listOf("2"), find("樹  在"))
    }

    @Test
    fun `a tag and dates narrow the result`() {
        assertEquals(listOf("1"), find("#奇怪"))
        assertEquals(emptyList<String>(), find("#沒有"))
        assertEquals(listOf("1"), find("to:2026-01"))
        assertEquals(listOf("2"), find("since:2026/2/1"))
    }

    @Test
    fun `dates that cannot be read are named`() {
        val query = queryOf("since:2026-13 to:2026 夢")
        assertEquals(listOf("since:2026-13"), query.unread)
        assertEquals(LocalDate.of(2026, 12, 31), query.to)
        assertEquals("夢", query.text)
    }
}
