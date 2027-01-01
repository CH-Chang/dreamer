package app.dreamer.messages

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import app.dreamer.data.AttachmentKind
import app.dreamer.data.noticeOf
import coil3.imageLoader
import coil3.request.CachePolicy
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.request.allowHardware
import coil3.size.Precision
import coil3.size.Scale
import coil3.toBitmap
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import java.io.IOException
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.roundToInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal data class PreparedFile(
    val file: File,
    val kind: AttachmentKind,
    val name: String,
    val type: String,
    val width: Int? = null,
    val height: Int? = null,
    val seconds: Int? = null,
    val isOnce: Boolean = false,
) {
    val size = file.length()
    val source get() = Uri.fromFile(file).toString()
}

private const val MAX_SIDE = 2560
private const val MAX_NAME_LENGTH = 100
private const val QUALITY = 88
private val stamp = DateTimeFormatter.ofPattern("yyyy-MM-dd HH.mm.ss")
private val photo = Regex("image/(jpe?g|hei[cf])")

private val audioTypes = mapOf(
    "audio/webm" to "audio/webm",
    "audio/mp4" to "audio/mp4",
    "audio/m4a" to "audio/mp4",
    "audio/x-m4a" to "audio/mp4",
    "audio/mpeg" to "audio/mpeg",
    "audio/mp3" to "audio/mpeg",
    "audio/ogg" to "audio/ogg",
    "audio/wav" to "audio/wav",
    "audio/wave" to "audio/wav",
    "audio/x-wav" to "audio/wav",
    "audio/vnd.wave" to "audio/wav",
    "audio/aac" to "audio/aac",
    "audio/x-aac" to "audio/aac",
    "audio/aac-adts" to "audio/aac",
    "audio/vnd.dlna.adts" to "audio/aac",
)

internal fun kindOf(type: String): Pair<AttachmentKind, String> = when {
    type.startsWith("image/") -> AttachmentKind.Image to if (photo.matches(type)) "image/jpeg" else "image/webp"
    type.startsWith("video/") -> AttachmentKind.Video to type
    type in audioTypes -> AttachmentKind.Audio to audioTypes.getValue(type)
    else -> throw noticeOf("只能傳圖片、影片，以及 MP3、M4A、AAC、WAV、OGG 或 WebM 音訊")
}

internal fun requireSize(kind: AttachmentKind, size: Long) {
    if (size == 0L) throw noticeOf("這個檔案是空的")
    if (size > kind.limit) throw noticeOf("${kind.label}不能超過 ${kind.limit shr 20} MB")
}

internal fun pictureName(name: String, type: String) =
    name.replace(Regex("""\.[^.]*$"""), "").take(MAX_NAME_LENGTH).ifEmpty { "圖片" } +
        "." + type.substringAfter('/').replace("jpeg", "jpg")

@Singleton
internal class FilePreparation @Inject constructor(@ApplicationContext private val context: Context) {
    private val folder = File(context.cacheDir, "outgoing").apply { deleteRecursively() }

    fun blank(extension: String): File {
        folder.mkdirs()
        return File(folder, "${UUID.randomUUID()}.$extension")
    }

    suspend fun prepare(uri: Uri): PreparedFile = withContext(Dispatchers.IO) {
        val (kind, type) = kindOf(context.contentResolver.getType(uri)?.substringBefore(';')?.lowercase().orEmpty())
        val (name, size) = describe(uri)
        if (kind == AttachmentKind.Image) picture(uri, name, type) else playable(uri, kind, name, type, size)
    }

    fun recording(file: File, seconds: Int): PreparedFile {
        requireSize(AttachmentKind.Audio, file.length())
        val name = "錄音 ${stamp.format(LocalDateTime.now())}.m4a"
        return PreparedFile(file, AttachmentKind.Audio, name, "audio/mp4", seconds = seconds)
    }

    private fun describe(uri: Uri): Pair<String, Long?> {
        val columns = arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        return context.contentResolver.query(uri, columns, null, null, null)?.use { row ->
            if (row.moveToFirst()) row.getString(0).orEmpty() to row.getLong(1).takeUnless { row.isNull(1) } else null
        } ?: ("" to null)
    }

    private suspend fun picture(uri: Uri, name: String, type: String): PreparedFile {
        val request = ImageRequest.Builder(context)
            .data(uri)
            .size(MAX_SIDE)
            .scale(Scale.FIT)
            .precision(Precision.INEXACT)
            .allowHardware(false)
            .memoryCachePolicy(CachePolicy.DISABLED)
            .build()
        val bitmap = (context.imageLoader.execute(request) as? SuccessResult)?.image?.toBitmap()
            ?: throw noticeOf("無法讀取這張圖片，請換一張")
        val file = blank(type.substringAfter('/'))
        if (!file.outputStream().use { bitmap.compress(formatOf(type), QUALITY, it) }) {
            throw noticeOf("無法處理這張圖片，請換一張")
        }
        requireSize(AttachmentKind.Image, file.length())
        return PreparedFile(file, AttachmentKind.Image, pictureName(name, type), type, bitmap.width, bitmap.height)
    }

    private fun playable(uri: Uri, kind: AttachmentKind, name: String, type: String, size: Long?): PreparedFile {
        if (size != null) requireSize(kind, size)
        val file = blank(type.substringAfter('/'))
        val input = context.contentResolver.openInputStream(uri) ?: throw IOException("Unreadable file")
        input.use { from -> file.outputStream().use(from::copyTo) }
        requireSize(kind, file.length())
        val title = name.takeLast(MAX_NAME_LENGTH).ifEmpty { kind.label }
        return detailed(PreparedFile(file, kind, title, type))
    }

    private fun detailed(prepared: PreparedFile): PreparedFile {
        val reader = MediaMetadataRetriever()
        try {
            reader.setDataSource(prepared.file.path)
            fun read(key: Int) = reader.extractMetadata(key)?.toIntOrNull()
            val seconds = read(MediaMetadataRetriever.METADATA_KEY_DURATION)?.let { (it / 1000f).roundToInt().coerceAtLeast(1) }
            val width = read(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
            val height = read(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
            val isTurned = (read(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION) ?: 0) % 180 != 0
            return prepared.copy(
                width = if (isTurned) height else width,
                height = if (isTurned) width else height,
                seconds = seconds,
            )
        } catch (_: RuntimeException) {
            prepared.file.delete()
            throw noticeOf("這支手機無法播放這個檔案，請換一個格式")
        } finally {
            reader.release()
        }
    }
}

@Suppress("DEPRECATION")
private fun formatOf(type: String) = when {
    type == "image/jpeg" -> Bitmap.CompressFormat.JPEG
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.R -> Bitmap.CompressFormat.WEBP_LOSSY
    else -> Bitmap.CompressFormat.WEBP
}
