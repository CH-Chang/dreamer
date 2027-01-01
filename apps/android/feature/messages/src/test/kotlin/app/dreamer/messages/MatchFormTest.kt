package app.dreamer.messages

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.saveable.SaverScope
import app.dreamer.data.Gender
import app.dreamer.data.MIN_MATCH_AGE
import app.dreamer.data.MatchProfile
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MatchFormTest {
    private val profile = MatchProfile(
        gender = Gender.Female,
        birthYear = 1995,
        region = "taipei",
        friends = emptyList(),
        romance = listOf(Gender.Male),
        wantedRegions = listOf("tainan"),
        minAge = 20,
        maxAge = 40,
        genderChangeableAt = "2027-01-20T00:00:00.000Z",
    )

    @Test
    fun `a new draft wants friends of any kind and is not ready`() {
        val draft = MatchDraft()
        assertEquals(emptyList<Gender>(), draft.friends)
        assertNull(draft.romance)
        assertEquals("$MIN_MATCH_AGE", draft.minAge.text.toString())
        assertNull(draft.profile)
    }

    @Test
    fun `a former profile comes back unchanged`() =
        assertEquals(profile.copy(genderChangeableAt = null), MatchDraft(profile).profile)

    @Test
    fun `needs a wish, a region and a whole birth year`() {
        assertNull(MatchDraft(profile.copy(friends = null, romance = null)).profile)
        assertNull(MatchDraft(profile.copy(region = "")).profile)
        val draft = MatchDraft(profile)
        draft.birthYear.setTextAndPlaceCursorAtEnd("199")
        assertNull(draft.profile)
    }

    @Test
    fun `an empty oldest age means no limit`() {
        val draft = MatchDraft(profile)
        draft.maxAge.setTextAndPlaceCursorAtEnd("")
        assertNull(draft.profile?.maxAge)
        assertEquals(20, draft.profile?.minAge)
        draft.maxAge.setTextAndPlaceCursorAtEnd("4.")
        assertNull(draft.profile)
    }

    @Test
    fun `an unfinished draft survives being saved`() {
        val former = profile.copy(friends = null)
        val desk = MatchDesk().apply { open() }
        desk.draftOf(former).birthYear.setTextAndPlaceCursorAtEnd("19")
        val scope = SaverScope { true }
        val saved = with(MatchDesk.Saver) { scope.save(desk) }!!
        val kept = MatchDesk.Saver.restore(saved)!!
        assertTrue(kept.isChanging)
        val restored = kept.draftOf(former)
        assertEquals("19", restored.birthYear.text.toString())
        assertNull(restored.friends)
        restored.birthYear.setTextAndPlaceCursorAtEnd("1995")
        assertEquals(former.copy(genderChangeableAt = null), restored.profile)
        kept.close()
        assertEquals("1995", kept.draftOf(former).birthYear.text.toString())
    }

    @Test
    fun `gender stays locked until its day`() {
        assertTrue(profile.isGenderLocked(Instant.parse("2027-01-19T00:00:00Z")))
        assertFalse(profile.isGenderLocked(Instant.parse("2027-01-21T00:00:00Z")))
    }

    @Test
    fun `toggles a pick`() {
        assertEquals(listOf(1, 2), listOf(1).toggled(2))
        assertEquals(listOf(1), listOf(1, 2).toggled(2))
    }
}
