package app.dreamer.data

import java.io.IOException
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.Serializable
import okhttp3.CacheControl
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.coroutines.executeAsync

@Serializable
private data class Opening(val url: String)

private val readableFor = 1.minutes
private val pause = 1.seconds

@Singleton
class OncePhotos @Inject internal constructor(
    private val api: Api,
    private val client: OkHttpClient,
    private val address: ServerAddress,
    account: AccountRepository,
    scope: CoroutineScope,
) {
    private val keys = ConcurrentHashMap<String, String>()

    init {
        account.onChange(scope) { keys.clear() }
    }

    suspend fun open(id: String, talk: Talk<*>): ByteArray = read(unseal(id, talk))

    private suspend fun unseal(id: String, talk: Talk<*>): String {
        val key = keys.getOrPut(id) { UUID.randomUUID().toString() }
        try {
            val (url) = api.call<Opening>("messages/openOnce", api.argument(id), api.argument(key))
            keys.remove(id)
            talk.messages.change { it.opened(id, OnceState.Opened) }
            return url
        } catch (error: ApiException) {
            val state = OnceState.entries.find { it != OnceState.Waiting && it.name.lowercase() == error.reason }
            if (state != null) talk.messages.change { it.opened(id, state) }
            throw error
        }
    }

    private suspend fun read(source: String): ByteArray {
        val request = Request.Builder().url(address.picture(Picture(source))).cacheControl(CacheControl.FORCE_NETWORK).build()
        return withTimeoutOrNull(readableFor) {
            var bytes: ByteArray? = null
            while (bytes == null) {
                try {
                    bytes = load(request)
                } catch (error: IOException) {
                    if (error.isFinal) throw error
                    delay(pause)
                }
            }
            bytes
        } ?: throw ApiException(404, Refusal("照片來不及載入，已經不能再看"))
    }

    private suspend fun load(request: Request) = client.newCall(request).executeAsync().use { response ->
        withContext(Dispatchers.IO) {
            if (!response.isSuccessful) throw ApiException(response.code, api.json.refusalOf(response.body.string()))
            response.body.bytes()
        }
    }
}

val Throwable.isFinal get() = this is ApiException && status in 400..499
