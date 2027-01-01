package app.dreamer.data

import android.security.keystore.KeyProperties
import android.security.keystore.KeyProtection
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.Mac
import javax.crypto.SecretKey
import javax.crypto.spec.SecretKeySpec
import javax.inject.Inject
import javax.inject.Singleton

internal const val HMAC = "HmacSHA256"

internal fun sha256(data: ByteArray) = MessageDigest.getInstance("SHA-256").digest(data).toHexString()

internal fun boundNonce(origin: String, nonce: String) = sha256("$origin\n$nonce".toByteArray())

internal fun canonicalRequest(method: String, path: String, date: String, nonce: String, body: ByteArray) =
    listOf("DREAMER-HMAC-SHA256", method, path, date, nonce, sha256(body)).joinToString("\n")

internal fun signatureOf(key: SecretKey, text: String) =
    Mac.getInstance(HMAC).apply { init(key) }.doFinal(text.toByteArray()).toHexString()

internal interface SigningKeys {
    fun save(alias: String, secret: String)
    fun find(alias: String): SecretKey?
    fun delete(alias: String)
}

@Singleton
internal class DeviceSigningKeys @Inject constructor() : SigningKeys {
    private val store by lazy { KeyStore.getInstance("AndroidKeyStore").apply { load(null) } }

    override fun save(alias: String, secret: String) {
        val protection = KeyProtection.Builder(KeyProperties.PURPOSE_SIGN)
            .setDigests(KeyProperties.DIGEST_SHA256)
            .build()
        store.setEntry(alias, KeyStore.SecretKeyEntry(SecretKeySpec(secret.toByteArray(), HMAC)), protection)
    }

    override fun find(alias: String) = store.getKey(alias, null) as SecretKey?

    override fun delete(alias: String) = store.deleteEntry(alias)
}
