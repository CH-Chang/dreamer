package app.dreamer.data

import android.content.Context
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.coroutines.executeAsync
import okio.buffer
import okio.sink

@Serializable
internal data class Asset(val name: String = "", @SerialName("browser_download_url") val url: String = "")

@Serializable
internal data class LatestRelease(@SerialName("tag_name") val tag: String = "", val assets: List<Asset> = emptyList())

data class Release(val version: String, val url: String)

private const val LATEST = "https://api.github.com/repos/CH-Chang/dreamer/releases/latest"
private const val DOWNLOADS = "/CH-Chang/dreamer/releases/download/"
private const val CHUNK = 65_536L
private val versionShape = Regex("\\d+(?:\\.\\d+)*")

private fun partsOf(version: String) = version.trim().removePrefix("v").removePrefix("V").split('-', '+').first()
    .takeIf(versionShape::matches)?.split('.')?.map(String::toLong)

internal fun isNewer(latest: String, current: String): Boolean {
    val next = partsOf(latest) ?: return false
    val mine = partsOf(current) ?: return false
    val place = (0 until maxOf(next.size, mine.size)).find { next.getOrElse(it) { 0 } != mine.getOrElse(it) { 0 } } ?: return false
    return next.getOrElse(place) { 0 } > mine.getOrElse(place) { 0 }
}

internal fun isAllowed(url: HttpUrl) = url.isHttps &&
    (url.host.endsWith(".githubusercontent.com") || url.host == "github.com" && url.encodedPath.startsWith(DOWNLOADS))

internal fun LatestRelease.update(current: String): Release? {
    if (tag.isBlank()) throw IOException("No version")
    if (!isNewer(tag, current)) return null
    val asset = assets.find {
        val name = it.name.lowercase()
        name.endsWith(".apk") && "debug" !in name && it.url.toHttpUrlOrNull()?.let(::isAllowed) == true
    } ?: throw IOException("No file")
    return Release(tag.trim(), asset.url)
}

@Singleton
class Releases @Inject internal constructor(
    @ApplicationContext context: Context,
    client: OkHttpClient,
    private val json: Json,
) {
    private val client = client.newBuilder()
        .addNetworkInterceptor { chain ->
            val url = chain.request().url
            if (url.host != "api.github.com" && !isAllowed(url)) throw IOException("Disallowed URL")
            chain.proceed(chain.request())
        }
        .build()
    private val folder = File(context.cacheDir, "update")

    val file = File(folder, "update.apk")

    suspend fun check(current: String): Release? {
        val request = Request.Builder().url(LATEST).header("Accept", "application/vnd.github+json").build()
        val text = client.newCall(request).executeAsync().use {
            if (!it.isSuccessful) throw IOException("HTTP ${it.code}")
            withContext(Dispatchers.IO) { it.body.string() }
        }
        return json.decodeFromString<LatestRelease>(text).update(current)
    }

    suspend fun download(release: Release, onProgress: (Int) -> Unit) = withContext(Dispatchers.IO) {
        clean()
        folder.mkdirs()
        val partial = File(folder, "update.part")
        client.newCall(Request.Builder().url(release.url).build()).executeAsync().use { response ->
            if (!response.isSuccessful) throw IOException("HTTP ${response.code}")
            val total = response.body.contentLength()
            var written = 0L
            partial.sink().buffer().use { sink ->
                while (true) {
                    ensureActive()
                    val read = response.body.source().read(sink.buffer, CHUNK)
                    if (read < 0) break
                    sink.emitCompleteSegments()
                    written += read
                    if (total > 0) onProgress((written * 100 / total).toInt().coerceAtMost(99))
                }
            }
            if (written == 0L || total > 0 && written != total) throw IOException("Incomplete download")
        }
        if (!partial.renameTo(file)) throw IOException("Cannot finish the file")
        onProgress(100)
    }

    suspend fun clean() {
        withContext(Dispatchers.IO) { folder.deleteRecursively() }
    }
}
