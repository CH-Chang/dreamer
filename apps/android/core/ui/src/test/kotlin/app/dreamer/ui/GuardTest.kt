package app.dreamer.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class GuardTest {
    private val visited = mutableListOf<Place>()
    private val guard = Guard()
    private val navigator = GuardedNavigator(
        object : Navigator {
            override fun go(place: Place) {
                visited += place
            }

            override fun back() = Unit
            override fun signIn() = Unit
        },
        guard,
    )

    @Test
    fun `goes at once without changes`() {
        navigator.go(Place.Explore)
        assertEquals(listOf<Place>(Place.Explore), visited)
    }

    @Test
    fun `asks before changes are lost`() {
        guard.watch(true)
        navigator.go(Place.Explore)
        assertNotNull(guard.asked)
        guard.stay()
        assertEquals(emptyList<Place>(), visited)
        navigator.go(Place.Me)
        guard.discard()
        assertNull(guard.asked)
        assertEquals(listOf<Place>(Place.Me), visited)
    }

    @Test
    fun `saved changes need no question`() {
        guard.watch(true)
        guard.release()
        navigator.go(Place.Me)
        assertEquals(listOf<Place>(Place.Me), visited)
    }
}
