package app.dreamer.data

import org.junit.Assert.assertEquals
import org.junit.Test

private fun comment(id: String, parentId: String? = null, author: Author? = Author("a", "A", "")) =
    Comment(id = id, content = id, author = author, parentId = parentId, isMine = false, createdAt = "")

class CommentsTest {
    private val comments =
        listOf(comment("a"), comment("b", author = null), comment("c", "a"), comment("d", "gone"), comment("e", "b"), comment("f", "a"))

    @Test
    fun `puts replies under what they answer`() {
        val threads = comments.threaded()
        assertEquals(listOf("a", "b"), threads.map { it.root.id })
        assertEquals(listOf(listOf("c", "f"), listOf("e")), threads.map { thread -> thread.replies.map(Comment::id) })
    }

    @Test
    fun `counts what leaves with a comment`() {
        assertEquals(3, comments.removedWith("a"))
        assertEquals(1, comments.removedWith("b"))
        assertEquals(1, comments.removedWith("f"))
    }
}
