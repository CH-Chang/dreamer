package app.dreamer.data

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.datastore.core.DataStore
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable

private const val ALIAS = "own-ai"
private const val CIPHER = "AES/GCM/NoPadding"
private const val IV_BYTES = 12
private const val TAG_BITS = 128

internal interface Vault {
    fun seal(text: String): String
    fun open(sealed: String): String?
}

@Singleton
internal class DeviceVault @Inject constructor() : Vault {
    private val store by lazy { KeyStore.getInstance("AndroidKeyStore").apply { load(null) } }

    override fun seal(text: String): String {
        val cipher = Cipher.getInstance(CIPHER).apply { init(Cipher.ENCRYPT_MODE, find() ?: create()) }
        return Base64.encodeToString(cipher.iv + cipher.doFinal(text.toByteArray()), Base64.NO_WRAP)
    }

    override fun open(sealed: String) = runCatching {
        val bytes = Base64.decode(sealed, Base64.NO_WRAP)
        val cipher = Cipher.getInstance(CIPHER)
        cipher.init(Cipher.DECRYPT_MODE, find(), GCMParameterSpec(TAG_BITS, bytes, 0, IV_BYTES))
        cipher.doFinal(bytes, IV_BYTES, bytes.size - IV_BYTES).decodeToString()
    }.getOrNull()

    private fun find() = store.getKey(ALIAS, null) as SecretKey?

    private fun create(): SecretKey {
        val shape = KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply { init(shape) }.generateKey()
    }
}

@Serializable
internal data class SavedAiKey(val owner: String = "", val sealed: String = "")

@Singleton
internal class AiKeyStore @Inject constructor(
    private val saved: DataStore<SavedAiKey>,
    private val sessions: SessionStore,
    private val vault: Vault,
) {
    val key = combine(saved.data, sessions.session) { saved, session ->
        saved.takeIf { it.sealed.isNotEmpty() && it.owner == session?.user?.id }
    }.distinctUntilChanged().map { it?.let { vault.open(it.sealed) } }

    suspend fun current() = key.first()

    suspend fun save(key: String) {
        val owner = sessions.current()?.user?.id ?: return
        saved.updateData { SavedAiKey(owner, vault.seal(key)) }
    }

    suspend fun forget() {
        saved.updateData { SavedAiKey() }
    }
}
