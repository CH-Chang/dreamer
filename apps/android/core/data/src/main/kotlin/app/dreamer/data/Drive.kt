package app.dreamer.data

import java.io.File
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

@Serializable
private data class DriveConfig(val mediaReader: String? = null)

@Serializable
private data class DriveFile(val id: String)

private const val UPLOAD = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id"
private const val DRIVE = "drive://"

@Singleton
class Drive @Inject internal constructor(
    private val api: Api,
    private val drive: DriveRequests,
    private val folders: DriveFolders,
) {
    suspend fun upload(
        file: File,
        type: String,
        name: String,
        folder: Subfolder? = null,
        properties: Map<String, String> = emptyMap(),
        onProgress: (Float) -> Unit = {},
    ): String {
        val reader = api.get<DriveConfig>("config").mediaReader
        val parent = folders.forUpload(folder)
        val fields = buildJsonObject {
            put("name", name)
            put("mimeType", type)
            putJsonArray("parents") { add(parent) }
            if (properties.isNotEmpty()) putJsonObject("properties") { properties.forEach { (key, value) -> put(key, value) } }
        }
        val address = drive.send("POST", UPLOAD, fields, mapOf("X-Upload-Content-Type" to type)).location
            ?: throw noticeOf("Google Drive 暫時無法使用，請稍後再試")
        val answer = drive.send("PUT", address, FileBody(file, type, onProgress))
        val id = drive.json.decodeFromString<DriveFile>(answer.text).id
        if (reader != null) share(id, reader)
        return DRIVE + id
    }

    suspend fun delete(source: String): Boolean = try {
        drive.send("DELETE", "$DRIVE_FILES/${source.removePrefix(DRIVE)}")
        true
    } catch (error: ApiException) {
        error.status == 404
    }

    private suspend fun share(id: String, reader: String) = try {
        val permission = buildJsonObject {
            put("type", "user")
            put("role", "reader")
            put("emailAddress", reader)
        }
        drive.send("POST", "$DRIVE_FILES/$id/permissions?sendNotificationEmail=false", permission)
    } catch (error: Exception) {
        withContext(NonCancellable) { delete(id) }
        throw error
    }
}
