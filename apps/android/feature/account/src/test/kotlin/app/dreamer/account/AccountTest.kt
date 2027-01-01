package app.dreamer.account

import app.dreamer.data.Artwork
import app.dreamer.data.ArtworkKind
import app.dreamer.data.ArtworkStatus
import app.dreamer.data.Dream
import app.dreamer.data.DreamKind
import app.dreamer.data.Generation
import app.dreamer.data.GenerationPhase
import app.dreamer.data.Language
import app.dreamer.data.Limit
import app.dreamer.data.LimitInput
import app.dreamer.data.Loaded
import app.dreamer.data.ModelKind
import app.dreamer.data.Release
import app.dreamer.data.User
import app.dreamer.data.UserPatch
import app.dreamer.data.Visibility
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AccountTest {
    private val user = User(id = "1", handle = "ann", name = "Ann", bio = "海", avatarUrl = "", defaultVisibility = Visibility.Public)

    private fun artwork(kind: ArtworkKind, status: ArtworkStatus = ArtworkStatus.Done, operation: String = "") =
        Artwork(id = "a", dreamId = "d", kind = kind, status = status, url = "drive://a", operation = operation)

    @Test
    fun `accepts only handles that can be used`() {
        assertEquals("ann", normalizeHandle(" @Ann "))
        assertTrue(isHandle("dream_01"))
        assertFalse(isHandle("ab"))
        assertFalse(isHandle("1ann"))
        assertFalse(isHandle("admin"))
        assertTrue(isHandle(suggestHandle()))
    }

    @Test
    fun `follows the language of the device`() {
        assertEquals(Language.China, languageOf("zh-Hans-TW"))
        assertEquals(Language.English, languageOf("en-GB"))
        assertEquals(Language.Taiwan, languageOf("zh-TW"))
        assertEquals(Language.Taiwan, languageOf("ja-JP"))
    }

    @Test
    fun `reads the digits of a code`() {
        assertEquals("123456", digitsOf("１２３ 456789"))
        assertEquals("", digitsOf("abc"))
    }

    @Test
    fun `sends only what changed`() {
        assertEquals(UserPatch(), changesOf(user, " Ann ", "海", "ann"))
        assertEquals(UserPatch(bio = ""), changesOf(user, "Ann", "", "ann"))
        assertEquals(UserPatch(handle = "anna"), changesOf(user, "Ann", "海", "anna"))
    }

    @Test
    fun `puts the finished artworks on their dreams`() {
        val dream = Dream(
            id = "d", date = "2027-01-01", kind = DreamKind.Night, title = "", description = "",
            visibility = Visibility.Public, isMine = true,
        )
        val done = artwork(ArtworkKind.Comic)
        val dreams = covered(listOf(dream, dream.copy(id = "e")), listOf(done, artwork(ArtworkKind.Video, ArtworkStatus.Failed)))
        assertEquals(listOf(listOf(done), emptyList()), dreams.map(Dream::artworks))
    }

    @Test
    fun `warns about work that would be lost`() {
        assertTrue(Generation(artwork(ArtworkKind.Comic), GenerationPhase.Working).isAtRisk)
        assertTrue(Generation(artwork(ArtworkKind.Video), GenerationPhase.Working).isAtRisk)
        assertFalse(Generation(artwork(ArtworkKind.Video, operation = "op"), GenerationPhase.Working).isAtRisk)
        assertTrue(Generation(artwork(ArtworkKind.Video, operation = "op"), GenerationPhase.Unsaved).isAtRisk)
        assertFalse(Generation(artwork(ArtworkKind.Comic), GenerationPhase.Failed).isAtRisk)
    }

    @Test
    fun `shows a quota as a waning moon`() {
        assertEquals(0.5, quotaPhase(0, 10), 0.0)
        assertEquals(0.25, quotaPhase(5, 10), 0.0)
        assertEquals(0.0, quotaPhase(12, 10), 0.0)
        assertEquals(0.0, quotaPhase(0, 0), 0.0)
    }

    @Test
    fun `reads amounts of up to four digits`() {
        assertEquals(0, amountOf("0"))
        assertEquals(9999, amountOf("9999"))
        assertNull(amountOf(""))
        assertNull(amountOf("-1"))
        assertNull(amountOf("12345"))
    }

    @Test
    fun `fills missing defaults of the system`() {
        val limits = listOf(Limit("1", ModelKind.Comic, "system", 3, 9), Limit("2", ModelKind.Video, "ann", 1, 1))
        assertEquals(
            listOf(LimitInput(ModelKind.Comic, "system", 3, 9), LimitInput(ModelKind.Video, "system", 5, 30)),
            defaultsOf(limits),
        )
    }

    @Test
    fun `tells the result of a check for updates`() {
        val release = Release("v2.0.0", "https://github.com")
        val now = Update(UpdatePhase.Checking)
        assertTrue(now.after(Loaded.Ready(release), isManual = false).isShown)
        assertEquals("目前已經是最新版本", now.after(Loaded.Ready(null), isManual = true).note)
        assertTrue(now.after(Loaded.Failed("x"), isManual = true).hasFailed)
        assertEquals(Update(), Update().after(Loaded.Failed("x"), isManual = false))
    }
}
