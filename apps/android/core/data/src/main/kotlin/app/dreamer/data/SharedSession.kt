package app.dreamer.data

import javax.inject.Inject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json

data class SharedCredentials(val userId: String, val token: String, val issuedAt: Long)

class SharedSession @Inject internal constructor(
    private val store: SessionStore,
    private val keys: SigningKeys,
    private val json: Json,
    private val connections: ConnectionStore,
) {
    val server get() = connections.address

    suspend fun read() = own()?.let { SharedCredentials(it.user.id, it.token, it.issuedAt) }

    suspend fun save(server: String, user: String, token: String, signingKey: String): Boolean {
        val mode = connections.connection.first().mode
        if (mode == ConnectionMode.Drive || mode != null && server != this.server) return false
        if (mode == null) connections.connectServer(server)
        store.open(json.decodeFromString<User>(user), token, signingKey)
        return true
    }

    suspend fun clear() {
        own()?.let { store.close(it.token) }
    }

    suspend fun sign(text: String): String? = withContext(Dispatchers.Default) {
        own()?.let { keys.find(it.keyAlias) }?.let { signatureOf(it, text) }
    }

    private suspend fun own() = if (connections.isDrive) null else store.current()
}
