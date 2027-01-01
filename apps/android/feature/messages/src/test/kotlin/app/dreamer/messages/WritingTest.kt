package app.dreamer.messages

import app.dreamer.data.AttachmentKind
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

private const val DREAMS = "https://dreamer.example/dream/"

class WritingTest {
    @Test
    fun `finds links and leaves the punctuation around them`() {
        val parts = splitLinks("看 https://a.example/b?c=1。好", DREAMS)
        assertEquals(listOf("看 ", "https://a.example/b?c=1", "。好"), parts.map(TextPart::text))
        assertEquals(listOf(null, "https://a.example/b?c=1", null), parts.map(TextPart::href))
    }

    @Test
    fun `knows a dream by its address`() {
        assertEquals("ab-1", splitLinks("${DREAMS}ab-1?x=1", DREAMS).single().dreamId)
        assertEquals(null, splitLinks("https://else.example/dream/ab-1", DREAMS).single().dreamId)
    }

    @Test
    fun `keeps plain text whole`() =
        assertEquals(listOf(TextPart("http:// 沒有網址")), splitLinks("http:// 沒有網址", DREAMS))

    @Test
    fun `writes lengths and sizes`() {
        assertEquals("1:05", clockLength(65))
        assertEquals("0.1 MB", megabytes(10))
        assertEquals("2.5 MB", megabytes(2_621_440))
    }

    @Test
    fun `shortens an older time to its day`() {
        assertEquals("3/9", shortTime("2026-03-09T04:00:00.000Z", LocalDate.of(2026, 5, 1)))
        assertEquals("2026/3/9", shortTime("2026-03-09T04:00:00.000Z", LocalDate.of(2027, 1, 1)))
    }

    @Test
    fun `tells the kinds of file apart`() {
        assertEquals(AttachmentKind.Image to "image/jpeg", kindOf("image/heic"))
        assertEquals(AttachmentKind.Image to "image/webp", kindOf("image/png"))
        assertEquals(AttachmentKind.Audio to "audio/mp4", kindOf("audio/x-m4a"))
        assertThrows(Exception::class.java) { kindOf("application/pdf") }
    }

    @Test
    fun `refuses empty and oversized files`() {
        requireSize(AttachmentKind.Image, AttachmentKind.Image.limit)
        assertThrows(Exception::class.java) { requireSize(AttachmentKind.Image, 0) }
        assertThrows(Exception::class.java) { requireSize(AttachmentKind.Image, AttachmentKind.Image.limit + 1) }
    }

    @Test
    fun `names a picture after its new format`() {
        assertEquals("海邊.jpg", pictureName("海邊.heic", "image/jpeg"))
        assertEquals("圖片.webp", pictureName(".png", "image/webp"))
    }
}
