package app.dreamer.messages

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ArrivalsTest {
    private val arrivals = Arrivals()

    @Test
    fun onlyNewMessagesArriveAndOnlyOnce() {
        arrivals.note(listOf("b", "a"))
        assertFalse(arrivals.take("b"))
        arrivals.note(listOf("c", "b", "a", "older"))
        assertTrue(arrivals.take("c"))
        assertFalse(arrivals.take("c"))
        assertFalse(arrivals.take("older"))
    }

    @Test
    fun manyAtOnceStayStill() {
        arrivals.note(listOf("a"))
        arrivals.note(listOf("f", "e", "d", "c", "b", "a"))
        assertFalse(arrivals.take("f"))
    }
}
