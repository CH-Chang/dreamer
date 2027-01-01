package app.dreamer.data

import java.io.IOException
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

private const val FILES = "https://github.com/CH-Chang/dreamer/releases/download/v1.8.0"

class ReleasesTest {
    private fun release(tag: String, vararg names: String) = LatestRelease(tag, names.map { Asset(it, "$FILES/$it") })

    @Test
    fun `compares versions by their numbers`() {
        assertTrue(isNewer("v1.10.0", "1.9.9"))
        assertTrue(isNewer("1.7.0.1", "1.7"))
        assertFalse(isNewer("v1.7.0", "1.7"))
        assertFalse(isNewer("nightly", "1.7.0"))
    }

    @Test
    fun `offers the signed file of a newer release`() {
        val latest = release("v1.8.0", "notes.txt", "dreamer-debug.apk", "dreamer.apk")
        assertEquals(Release("v1.8.0", "$FILES/dreamer.apk"), latest.update("1.7.0"))
        assertNull(latest.update("1.8.0"))
        assertThrows(IOException::class.java) { release("v1.8.0", "dreamer-debug.apk").update("1.7.0") }
    }

    @Test
    fun `downloads only from the releases on GitHub`() {
        assertTrue(isAllowed("$FILES/dreamer.apk".toHttpUrl()))
        assertTrue(isAllowed("https://release-assets.githubusercontent.com/x".toHttpUrl()))
        assertFalse(isAllowed("http://github.com/CH-Chang/dreamer/releases/download/x".toHttpUrl()))
        assertFalse(isAllowed("https://github.com/someone/else/releases/download/x".toHttpUrl()))
    }
}
