package app.dreamer.data

import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private fun message(time: Int) = Message("m$time", text = "$time", isMine = false, createdAt = "%03d".format(time))

private fun page(times: Iterable<Int>, nextCursor: String? = "next") = Page(times.map(::message), nextCursor)

private val Listed<Message>.times get() = items.map { it.text.toInt() }

class ThreadTest {
    private val opened = Listed<Message>().refreshed(page(20 downTo 11, "older")).extended(page(10 downTo 1, null))

    @Test
    fun `keeps older messages when new ones arrive`() {
        val thread = opened.refreshed(page(23 downTo 14))
        assertEquals((23 downTo 1).toList(), thread.times)
        assertEquals(null, thread.cursor)
    }

    @Test
    fun `drops a message that was taken back`() {
        val latest = page((20 downTo 10).filter { it != 15 })
        assertEquals((20 downTo 1).filter { it != 15 }, opened.refreshed(latest).times)
    }

    @Test
    fun `starts over when too many messages were missed`() {
        val thread = opened.refreshed(page(60 downTo 51))
        assertEquals((60 downTo 51).toList(), thread.times)
        assertEquals("next", thread.cursor)
    }

    @Test
    fun `asks again when a message was added meanwhile`() = runTest {
        var asked = 0
        lateinit var list: LiveList<Message>
        list = LiveList {
            if (asked++ == 0) list.change { it.with(message(3)) }
            page(asked + 1 downTo 1, null)
        }
        list.refresh()
        assertEquals(2, asked)
        assertEquals(listOf(3, 2, 1), list.state.value.times)
    }

    @Test
    fun `reads the whole thread again after a message was taken back`() = runTest {
        var isTaken = false
        val list = LiveList { cursor: String? ->
            if (cursor == null) page(4 downTo 3) else page(listOf(2, 1).filter { it != 2 || !isTaken }, null)
        }
        list.refresh()
        list.extend()
        isTaken = true
        list.refresh(isWhole = true)
        assertEquals(listOf(4, 3, 1), list.state.value.times)
    }

    @Test
    fun `tells which conversation a signal is about`() {
        assertTrue(Signal("message", handle = "moon").concerns("moon"))
        assertTrue(Signal("match", code = "a1").concerns(matchKey("a1")))
        assertTrue(Signal().concerns("moon"))
        assertFalse(Signal("message", handle = "moon").concerns("sun"))
    }
}
