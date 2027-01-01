package app.dreamer.dream

import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import androidx.core.content.FileProvider
import app.dreamer.data.noticeOf
import java.io.File
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val ALBUM = "夢貘"
private val unsafe = Regex("""[\\/:*?"<>|\n\r\t]""")

internal fun typeOf(file: File) = when (val extension = file.extension.lowercase()) {
    "mp4", "webm" -> "video/$extension"
    "jpg" -> "image/jpeg"
    else -> "image/$extension"
}

internal fun safeName(name: String) = name.replace(unsafe, " ").trim().take(80).ifEmpty { "夢境" }

internal suspend fun Context.sharePicture(file: File, name: String) {
    val copy = withContext(Dispatchers.IO) {
        val folder = File(cacheDir, "shared")
        folder.deleteRecursively()
        file.copyTo(File(folder, "${safeName(name)}.${file.extension}"), overwrite = true)
    }
    val uri = FileProvider.getUriForFile(this, "$packageName.pictures", copy)
    val intent = Intent(Intent.ACTION_SEND)
        .setType(typeOf(copy))
        .putExtra(Intent.EXTRA_STREAM, uri)
        .putExtra(Intent.EXTRA_TITLE, name)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    intent.clipData = ClipData.newUri(contentResolver, name, uri)
    startActivity(Intent.createChooser(intent, null))
}

internal suspend fun Context.savePicture(file: File, name: String) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return sharePicture(file, name)
    withContext(Dispatchers.IO) { store(file, name) }
}

@RequiresApi(Build.VERSION_CODES.Q)
private fun Context.store(file: File, name: String) {
    val type = typeOf(file)
    val isVideo = type.startsWith("video/")
    val volume = MediaStore.VOLUME_EXTERNAL_PRIMARY
    val shelf = if (isVideo) MediaStore.Video.Media.getContentUri(volume) else MediaStore.Images.Media.getContentUri(volume)
    val folder = if (isVideo) Environment.DIRECTORY_MOVIES else Environment.DIRECTORY_PICTURES
    val values = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, "${safeName(name)}.${file.extension}")
        put(MediaStore.MediaColumns.MIME_TYPE, type)
        put(MediaStore.MediaColumns.RELATIVE_PATH, "$folder/$ALBUM")
        put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val uri = contentResolver.insert(shelf, values) ?: throw unsaved()
    try {
        val output = contentResolver.openOutputStream(uri) ?: throw unsaved()
        output.use { target -> file.inputStream().use { it.copyTo(target) } }
        contentResolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
    } catch (_: IOException) {
        contentResolver.delete(uri, null, null)
        throw unsaved()
    }
}

private fun unsaved() = noticeOf("無法儲存這個檔案，請檢查空間後再試")
