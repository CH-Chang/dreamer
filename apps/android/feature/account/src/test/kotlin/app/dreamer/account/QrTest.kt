package app.dreamer.account

import java.security.MessageDigest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private const val SHORT = "64c0a32d1f8b1380164b1c3e9c7c72f5cddd2f8438edcc5366b344c4d7561128"
private const val LONG = "c79526c4a815e3df639e7bfe5146f04134679e4e992b3dd383493fa4cd1d9968"
private const val ADDRESS = "otpauth://totp/%E5%A4%A2%E8%B2%98:dream_ann?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP" +
    "&issuer=%E5%A4%A2%E8%B2%98&algorithm=SHA1&digits=6&period=30"

class QrTest {
    private fun hash(modules: Array<BooleanArray>): String {
        val text = modules.joinToString("\n") { row -> row.joinToString("") { if (it) "1" else "0" } }
        return MessageDigest.getInstance("SHA-256").digest(text.toByteArray()).joinToString("") { "%02x".format(it) }
    }

    private fun hashes(text: String) = Qr.grids(text).map { hash(it.modules) }

    @Test
    fun `draws the same code as the web`() {
        assertTrue(SHORT in hashes("夢貘"))
        assertTrue(LONG in hashes(ADDRESS))
    }

    @Test
    fun `grows with the text`() {
        assertEquals(21, Qr.encode("夢貘").size)
        assertEquals(45, Qr.encode(ADDRESS).size)
    }
}
