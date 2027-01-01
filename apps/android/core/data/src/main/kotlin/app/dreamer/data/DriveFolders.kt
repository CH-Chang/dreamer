package app.dreamer.data

import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import okhttp3.HttpUrl.Companion.toHttpUrl

enum class Subfolder(internal val key: String, internal val label: String) {
    Comic("comic", "漫畫"),
    Video("video", "影片"),
    Message("message", "私訊"),
}

enum class FolderLayout(internal val key: String) { Together("together"), Split("split") }

data class MediaFolder(
    val id: String,
    val name: String,
    val layout: FolderLayout,
    val link: String,
    val isTrashed: Boolean,
    val chosenAt: String,
)

@Serializable
private data class DriveFolder(
    val id: String,
    val name: String,
    val webViewLink: String = "",
    val trashed: Boolean = false,
    val appProperties: Map<String, String> = emptyMap(),
) {
    fun toFolder() = MediaFolder(
        id = id,
        name = name,
        layout = if (appProperties["layout"] == FolderLayout.Split.key) FolderLayout.Split else FolderLayout.Together,
        link = webViewLink,
        isTrashed = trashed,
        chosenAt = appProperties["chosen"].orEmpty(),
    )
}

@Serializable
private data class FolderList(val files: List<DriveFolder> = emptyList())

const val DEFAULT_FOLDER = "夢貘"
private const val FOLDER_TYPE = "application/vnd.google-apps.folder"
private const val FIELDS = "id,name,webViewLink,trashed,appProperties"
private val media = mapOf("dreamer" to "media")

private fun marked(key: String, value: String) = "appProperties has { key='$key' and value='$value' }"

private fun chosen(layout: FolderLayout? = null) =
    media + ("chosen" to Instant.now().toString()) + listOfNotNull(layout?.let { "layout" to it.key })

@Singleton
class DriveFolders @Inject internal constructor(
    private val drive: DriveRequests,
    account: AccountRepository,
    scope: CoroutineScope,
) {
    private val turn = Mutex()
    private val replacement = MutableStateFlow<String?>(null)
    private var known: MediaFolder? = null

    val replacedBy = replacement.asStateFlow()

    init {
        account.onChange(scope) {
            known = null
            replacement.value = null
        }
    }

    fun forgetReplacement() {
        replacement.value = null
    }

    suspend fun list(): List<MediaFolder> {
        val folders = search(marked("dreamer", "media")).toMutableList()
        known?.takeIf { folder -> folders.none { it.id == folder.id } }?.let { read(it.id) }?.let(folders::add)
        return folders.map(DriveFolder::toFolder).sortedByDescending(MediaFolder::chosenAt)
    }

    suspend fun saveFirstChoice(name: String, layout: FolderLayout) =
        turn.withLock { update(findOrCreate().id, name, chosen(layout)) }

    suspend fun change(id: String, name: String? = null, layout: FolderLayout? = null) =
        turn.withLock { update(id, name, chosen(layout)) }

    suspend fun startNew(name: String, layout: FolderLayout) = turn.withLock { createHome(name, chosen(layout)) }

    suspend fun switchTo(id: String) = change(id)

    internal suspend fun forUpload(kind: Subfolder?): String = turn.withLock {
        val home = findOrCreate()
        val isApart = kind == Subfolder.Message || home.layout == FolderLayout.Split
        if (kind != null && isApart) subfolder(home.id, kind) else home.id
    }

    private suspend fun findOrCreate(): MediaFolder {
        val newest = list().firstOrNull()
        if (newest != null && !newest.isTrashed) return newest.also { known = it }
        val lost = newest ?: known
        if (lost != null) {
            val properties = if (lost.chosenAt.isEmpty()) media else chosen(lost.layout)
            return createHome(lost.name, properties).also { replacement.value = it.name }
        }
        val unmarked = search("name='$DEFAULT_FOLDER'", "trashed=false").firstOrNull()
        return if (unmarked == null) createHome(DEFAULT_FOLDER, media) else update(unmarked.id, null, media)
    }

    private suspend fun subfolder(home: String, kind: Subfolder): String {
        val found = search(marked("dreamer", kind.key), marked("home", home), "trashed=false").firstOrNull()
        return found?.id ?: create(kind.label, mapOf("dreamer" to kind.key, "home" to home), home).id
    }

    private suspend fun createHome(name: String, properties: Map<String, String>) =
        create(name, properties).toFolder().also { known = it }

    private suspend fun create(name: String, properties: Map<String, String>, parent: String? = null) =
        write("POST", "$DRIVE_FILES?fields=$FIELDS", name, properties, parent)

    private suspend fun update(id: String, name: String?, properties: Map<String, String>) =
        write("PATCH", "$DRIVE_FILES/$id?fields=$FIELDS", name, properties).toFolder().also { known = it }

    private suspend fun write(
        method: String,
        url: String,
        name: String?,
        properties: Map<String, String>,
        parent: String? = null,
    ): DriveFolder {
        val body = buildJsonObject {
            if (name != null) put("name", name)
            if (method == "POST") put("mimeType", FOLDER_TYPE)
            if (parent != null) putJsonArray("parents") { add(parent) }
            putJsonObject("appProperties") { properties.forEach { (key, value) -> put(key, value) } }
        }
        return drive.json.decodeFromString(drive.send(method, url, body).text)
    }

    private suspend fun search(vararg conditions: String): List<DriveFolder> {
        val query = listOf("mimeType='$FOLDER_TYPE'", "'me' in owners", *conditions).joinToString(" and ")
        val url = DRIVE_FILES.toHttpUrl().newBuilder()
            .addQueryParameter("q", query)
            .addQueryParameter("fields", "files($FIELDS)")
            .addQueryParameter("orderBy", "createdTime desc")
            .addQueryParameter("pageSize", "100")
            .build()
        return drive.read<FolderList>(url.toString()).files
    }

    private suspend fun read(id: String): DriveFolder? = try {
        drive.read<DriveFolder>("$DRIVE_FILES/$id?fields=$FIELDS")
    } catch (error: ApiException) {
        if (error.status == 404) null else throw error
    }
}
