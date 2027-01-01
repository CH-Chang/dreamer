package app.dreamer.data

import org.junit.Assert.assertEquals
import org.junit.Test

class RelationsTest {
    private val stranger = Relation(follows = false, followedBy = true, blocked = false)
    private val profile = Profile("sheep", "Sheep", "", "", publicDreams = 1, followers = 4, following = 2, relation = stranger)

    @Test
    fun `counts a new follower at once`() {
        val followed = profile.with(stranger.after(RelationAct.Follow))
        assertEquals(5, followed.followers)
        assertEquals(2, followed.following)
        assertEquals(true, followed.relation?.follows)
    }

    @Test
    fun `changes nothing without a relation`() {
        assertEquals(profile, profile.with(null))
        assertEquals(4, profile.with(stranger).followers)
    }
}
