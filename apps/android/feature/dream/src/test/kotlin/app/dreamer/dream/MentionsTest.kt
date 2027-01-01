package app.dreamer.dream

import app.dreamer.data.Author
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class MentionsTest {
    private val sheep = Author("sheep", "綿羊", "")
    private val moon = Author("moon", "Luna", "")

    @Test
    fun `finds the mention being typed`() {
        assertEquals(MentionQuery(3, "sh"), findMention("你好 @sh", 6))
        assertEquals(MentionQuery(1, ""), findMention("嗨@", 2))
        assertNull(findMention("me@example", 10))
        assertNull(findMention("@sheep 你好", 9))
    }

    @Test
    fun `completes it and keeps the rest`() {
        assertEquals("嗨 @sheep 晚安" to 9, completeMention("嗨 @sh 晚安", MentionQuery(2, "sh"), "sheep"))
    }

    @Test
    fun `splits only known people`() {
        val parts = splitMentions("@sheep 和 @nobody", listOf(sheep))
        assertEquals(listOf("@sheep", " 和 ", "@nobody"), parts.map(TextPart::text))
        assertEquals(listOf(sheep, null, null), parts.map(TextPart::mentioned))
    }

    @Test
    fun `matches a handle or a name`() {
        val people = listOf(sheep, moon)
        assertEquals(listOf(moon), people.matching(MentionQuery(0, "lun")))
        assertEquals(listOf(sheep), people.matching(MentionQuery(0, "綿")))
        assertEquals(emptyList<Author>(), people.matching(null))
    }
}
