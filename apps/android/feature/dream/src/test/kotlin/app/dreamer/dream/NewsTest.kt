package app.dreamer.dream

import app.dreamer.data.Artwork
import app.dreamer.data.ArtworkKind
import app.dreamer.data.ArtworkStatus
import app.dreamer.data.Generation
import app.dreamer.data.GenerationPhase
import app.dreamer.data.Usage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

private fun work(id: String, kind: ArtworkKind = ArtworkKind.Video) =
    Artwork(id = id, dreamId = "dream", kind = kind, status = ArtworkStatus.Generating, url = "")

class NewsTest {
    @Test
    fun `tells about videos once`() {
        val failed = Generation(work("1"), GenerationPhase.Failed)
        val news = newsOf(listOf(failed), null, emptySet())
        assertEquals("影片沒有完成", news?.text)
        assertNull(newsOf(listOf(failed), null, setOf(news!!.key)))
        assertEquals("影片完成了", newsOf(listOf(failed), work("2"), emptySet())?.text)
    }

    @Test
    fun `stays quiet about work and comics`() {
        val quiet = listOf(
            Generation(work("1"), GenerationPhase.Working),
            Generation(work("2", ArtworkKind.Comic), GenerationPhase.Failed),
        )
        assertNull(newsOf(quiet, null, emptySet()))
    }

    @Test
    fun `says how much is left`() {
        assertEquals("今日還有 1 次，本月還有 3 次", quotaText(Usage(1, 2, 2, 5)))
        assertEquals("今日還有 0 次，本月還有 3 次，明天再來", quotaText(Usage(2, 2, 2, 5)))
        assertEquals("今日還有 0 次，本月還有 0 次，目前沒有開放", quotaText(Usage(0, 0, 0, 0)))
    }
}
