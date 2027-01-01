package app.dreamer.journal

import androidx.navigation3.runtime.NavKey
import app.dreamer.data.Capabilities
import app.dreamer.data.Circle
import app.dreamer.ui.Place
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private fun trail(isSignedIn: Boolean, capabilities: Capabilities = Capabilities.Server) =
    Trail(mutableListOf<NavKey>(if (isSignedIn) Place.Calendar else Place.Landing), isSignedIn, capabilities)

private fun labels(isSignedIn: Boolean, capabilities: Capabilities) = tabsFor(isSignedIn, capabilities).map(Tab::label)

class TrailTest {
    @Test
    fun `a tab starts over and its back leads home`() {
        val trail = trail(true)
        trail.go(Place.Explore)
        trail.go(Place.Dream("1"))
        trail.back()
        assertEquals(Place.Explore, trail.top)
        trail.back()
        assertEquals(Place.Calendar, trail.top)
        trail.back()
        assertTrue(trail.isLeaving)
    }

    @Test
    fun `a visitor goes on where an account was needed`() {
        val trail = trail(false)
        trail.go(Place.Conversation("moon"))
        assertEquals(Place.Landing, trail.top)
        trail.settle(isSignedIn = true, hasExpired = false)
        assertEquals(Place.Conversation("moon"), trail.top)
    }

    @Test
    fun `an expired session returns to its page and a sign-out does not`() {
        val expired = trail(true).apply { go(Place.Settings) }
        expired.settle(isSignedIn = false, hasExpired = true)
        expired.settle(isSignedIn = true, hasExpired = false)
        assertEquals(Place.Settings, expired.top)

        val left = trail(true).apply { go(Place.Settings) }
        left.settle(isSignedIn = false, hasExpired = false)
        left.settle(isSignedIn = true, hasExpired = false)
        assertEquals(Place.Calendar, left.top)
    }

    @Test
    fun `a diary in Drive has no shared pages`() {
        val trail = trail(true, Capabilities.Drive)
        for (place in listOf(Place.Explore, Place.Person("moon"), Place.Inbox, Place.Matching, Place.Admin)) {
            trail.go(Place.Settings)
            trail.go(place)
            assertEquals(Place.Calendar, trail.top)
        }
        trail.go(Place.Dream("1"))
        assertEquals(Place.Dream("1"), trail.top)
        trail.settle(isSignedIn = false, hasExpired = false)
        assertEquals(Place.Landing, trail.top)
    }

    @Test
    fun `the dock follows the connection`() {
        assertEquals(listOf("日曆", "探索", "夢境", "訊息", "我的"), labels(true, Capabilities.Server))
        assertEquals(listOf("探索", "夢境", "登入"), labels(false, Capabilities.Server))
        assertEquals(listOf("日曆", "搜尋", "我的"), labels(true, Capabilities.Drive))
        assertEquals(listOf("登入"), labels(false, Capabilities.Drive))
    }

    @Test
    fun `links open their page`() {
        fun open(path: String, query: String? = null) = placeOf(path.split('/')) { query }
        assertEquals(Place.Dream("7"), open("dream/7"))
        assertEquals(Place.Person("moon"), open("@moon"))
        assertEquals(Place.People(Circle.Followers, "moon"), open("@moon/followers"))
        assertEquals(Place.MatchChat("x"), open("messages/dream-friends/x"))
        assertEquals(Place.Search("海"), open("search", "海"))
        assertEquals(null, open("unknown"))
    }
}
