package app.dreamer.data

import javax.crypto.spec.SecretKeySpec
import org.junit.Assert.assertEquals
import org.junit.Test

class SigningTest {
    @Test
    fun `signs like the web app`() {
        val body = """["海"]""".toByteArray()
        val request = canonicalRequest("POST", "/api/dreams/create", "2027-01-01T00:00:00.000Z", "nonce", body)
        assertEquals("372d30b567bbfdccb26e6905d7f16d15e938b562ff2bfaae619852d369b28f36", signatureOf(SecretKeySpec("secret".toByteArray(), HMAC), request))
    }

    @Test
    fun `binds a nonce to its server`() {
        assertEquals("dcd3afccafb19418bfa963fe5b60e010af71780836e614edb18fecbc5053945e", boundNonce("https://dreamer.test", "nonce"))
    }
}
