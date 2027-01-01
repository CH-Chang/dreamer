package app.dreamer.data

import android.content.Context
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.coroutines.executeAsync
import okio.buffer
import okio.sink

private const val LARGEST_CACHE = 200L * 1024 * 1024
private const val CHUNK = 65_536L
private const val PARTIAL = "part"

val Throwable.isGone get() = this is ApiException && status == 404 && reason == "gone"

fun extensionOf(type: String) = type.substringAfter('/').substringBefore(';').substringBefore('+').ifEmpty { "bin" }

@Singleton
class MediaFiles @Inject internal constructor(
    @ApplicationContext context: Context,
    private val client: OkHttpClient,
    private val address: ServerAddress,
    private val json: Json,
    account: AccountRepository,
    scope: CoroutineScope,
) {
    private val folder = File(context.cacheDir, "media")
    private val turns = ConcurrentHashMap<String, Mutex>()
    private val lost = MutableSharedFlow<Unit>(extraBufferCapacity = 1)

    val gone = lost.asSharedFlow()

    init {
        account.onChange(scope) { withContext(Dispatchers.IO) { folder.deleteRecursively() } }
    }

    suspend fun file(source: String, onProgress: (Float) -> Unit = {}): File = withContext(Dispatchers.IO) {
        val key = keyOf(source)
        turns.getOrPut(key, ::Mutex).withLock {
            find(key)?.also { it.setLastModified(System.currentTimeMillis()) } ?: download(source, key, onProgress)
        }
    }

    suspend fun isGone(source: String): Boolean = withContext(Dispatchers.IO) {
        val request = Request.Builder().url(address.picture(Picture(source))).header("Range", "bytes=0-0").build()
        val check = attempt {
            client.newCall(request).executeAsync().use {
                !it.isSuccessful && ApiException(it.code, json.refusalOf(it.body.string())).isGone
            }
        }
        (check as? Loaded.Ready)?.value == true
    }

    suspend fun remember(source: String, file: File): File = withContext(Dispatchers.IO) {
        folder.mkdirs()
        file.copyTo(File(folder, "${keyOf(source)}.${file.extension}"), overwrite = true).also { trim() }
    }

    private fun keyOf(source: String) = source.substringAfter("://").replace(Regex("[^\\w-]"), "_")

    private fun find(key: String) =
        folder.listFiles { file -> file.nameWithoutExtension == key && file.extension != PARTIAL }?.firstOrNull()

    private suspend fun download(source: String, key: String, onProgress: (Float) -> Unit): File {
        val request = Request.Builder().url(address.picture(Picture(source))).build()
        return client.newCall(request).executeAsync().use { response ->
            if (!response.isSuccessful) {
                val error = ApiException(response.code, json.refusalOf(response.body.string()))
                if (error.isGone) lost.tryEmit(Unit)
                throw error
            }
            folder.mkdirs()
            val partial = File(folder, "$key.$PARTIAL")
            save(response, partial, onProgress)
            val file = File(folder, "$key.${extensionOf(response.header("Content-Type").orEmpty())}")
            partial.renameTo(file)
            trim()
            file
        }
    }

    private suspend fun save(response: Response, file: File, onProgress: (Float) -> Unit) = withContext(Dispatchers.IO) {
        val total = response.body.contentLength()
        var loaded = 0L
        file.sink().buffer().use { sink ->
            while (true) {
                ensureActive()
                val read = response.body.source().read(sink.buffer, CHUNK)
                if (read < 0) break
                sink.emitCompleteSegments()
                loaded += read
                if (total > 0) onProgress((loaded.toFloat() / total).coerceAtMost(1f))
            }
        }
    }

    private fun trim() {
        val files = folder.listFiles().orEmpty().sortedByDescending(File::lastModified)
        var total = 0L
        for (file in files) {
            total += file.length()
            if (total > LARGEST_CACHE && file != files.first()) file.delete()
        }
    }
}
