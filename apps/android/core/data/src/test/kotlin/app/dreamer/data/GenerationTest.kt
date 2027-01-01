package app.dreamer.data

import java.io.IOException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private fun artwork(id: String, status: ArtworkStatus, kind: ArtworkKind = ArtworkKind.Comic, operation: String = "") =
    Artwork(id = id, kind = kind, status = status, url = if (status == ArtworkStatus.Done) "drive://$id" else "", operation = operation)

class GenerationTest {
    @Test
    fun `keeps only the latest failure of a kind`() {
        val works = listOf(
            artwork("1", ArtworkStatus.Failed),
            artwork("2", ArtworkStatus.Failed),
            artwork("3", ArtworkStatus.Done),
            artwork("4", ArtworkStatus.Lost),
            artwork("5", ArtworkStatus.Generating),
        )
        val art = artOf(works, emptyMap())
        assertEquals(listOf("3"), art.finished.map(Artwork::id))
        assertEquals(listOf("4"), art.lost.map(Artwork::id))
        assertEquals(listOf("1", "5"), art.unfinished.map { it.artwork.id })
    }

    @Test
    fun `tells how far a work is`() {
        val comic = artwork("1", ArtworkStatus.Generating)
        val video = artwork("2", ArtworkStatus.Generating, ArtworkKind.Video, "operation")
        assertEquals(ArtworkState.Interrupted, ArtworkProgress(comic, null).state)
        assertEquals(ArtworkState.Busy, ArtworkProgress(video, null).state)
        assertEquals(ArtworkState.Busy, ArtworkProgress(comic, Generation(comic, GenerationPhase.Saving)).state)
        assertEquals(ArtworkState.Blocked, ArtworkProgress(video, Generation(video, GenerationPhase.Blocked)).state)
        assertEquals(ArtworkState.Failed, ArtworkProgress(comic, Generation(comic, GenerationPhase.Failed)).state)
        assertFalse(video.copy(operation = "claimed").isWaitingForVideo)
    }

    @Test
    fun `waits out only passing trouble`() {
        assertTrue(IOException().isPassing)
        assertTrue(noticeOf("", 503).isPassing)
        assertFalse(noticeOf("", 404).isPassing)
        assertFalse(accessRequired().isPassing)
    }
}
