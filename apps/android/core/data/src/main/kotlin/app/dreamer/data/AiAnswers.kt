package app.dreamer.data

import java.util.Base64
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull

class Media(val bytes: ByteArray, val mimeType: String)

sealed interface VideoState {
    data object Running : VideoState
    data class Failed(val notice: String) : VideoState
    class Done(val media: Media) : VideoState
}

const val VIDEO_EXPIRED = "影片的製作結果已經過期，Google 不再保留它，請再生成一次"
private const val VIDEO_FAILED = "影片生成失敗"
private const val VIDEO_REFUSED = "AI 沒有產生影片，內容可能未通過安全檢查，請調整夢境內容後再試"
private val listMarker = Regex("""^(?:[（(]?\d{1,2}(?:[、)）．]|[.:：](?!\d))|[*•]\s+|-(?!\d))""")

internal fun JsonElement?.at(vararg path: Any): JsonElement? = path.fold(this) { current, key ->
    when (key) {
        is Int -> (current as? JsonArray)?.getOrNull(key)
        else -> (current as? JsonObject)?.get(key as String)
    }
}

internal fun JsonElement?.textAt(vararg path: Any) =
    (at(*path) as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull.orEmpty()

private fun JsonElement?.listAt(vararg path: Any): List<JsonElement> = (at(*path) as? JsonArray).orEmpty()

private fun JsonElement?.isTrueAt(key: String) = (at(key) as? JsonPrimitive)?.booleanOrNull == true

private fun partsOf(answer: JsonElement) =
    answer.listAt("candidates", 0, "content", "parts").filterNot { it.isTrueAt("thought") }

private fun mediaOf(data: String, mimeType: String) = Media(Base64.getDecoder().decode(data), mimeType)

internal fun readText(answer: JsonElement) =
    partsOf(answer).firstNotNullOfOrNull { it.textAt("text").trim().ifEmpty { null } }.orEmpty()

internal fun readTitles(text: String) =
    text.lines().map { it.trim().replace(listMarker, "").trim() }.filter(String::isNotEmpty).take(3)

fun readOperation(answer: JsonElement) = answer.textAt("name").ifEmpty { answer.textAt("id") }

fun readImage(answer: JsonElement): Media? = partsOf(answer).firstNotNullOfOrNull { part ->
    val data = part.textAt("inlineData", "data").ifEmpty { part.textAt("inline_data", "data") }
    val type = part.textAt("inlineData", "mimeType").ifEmpty { part.textAt("inline_data", "mime_type") }
    if (data.isEmpty()) null else mediaOf(data, type.ifEmpty { "image/png" })
}

fun readVideo(answer: JsonElement): VideoState {
    val status = answer.textAt("status")
    if (status.isNotEmpty()) return readInteraction(answer, status)
    if (!answer.isTrueAt("done")) return VideoState.Running
    if (answer.at("error") is JsonObject) {
        return VideoState.Failed(answer.textAt("error", "message").ifEmpty { VIDEO_FAILED })
    }
    val video = videoOf(answer.at("response", "videos", 0), "bytesBase64Encoded", "mimeType")
    if (video != null) return video
    val refused = (answer.at("response", "raiMediaFilteredCount") as? JsonPrimitive)?.intOrNull ?: 0
    return VideoState.Failed(if (refused > 0) VIDEO_REFUSED else VIDEO_FAILED)
}

private fun readInteraction(answer: JsonElement, status: String): VideoState {
    if (status == "in_progress" || status == "queued") return VideoState.Running
    if (status != "completed") return VideoState.Failed(answer.textAt("errors", 0, "message").ifEmpty { VIDEO_FAILED })
    val video = answer.listAt("steps")
        .filter { it.textAt("type") == "model_output" }
        .flatMap { it.listAt("content") }
        .find { it.textAt("type") == "video" }
    return videoOf(video, "data", "mime_type") ?: VideoState.Failed(VIDEO_REFUSED)
}

private fun videoOf(value: JsonElement?, field: String, typeField: String): VideoState? {
    val data = value.textAt(field).ifEmpty { return null }
    return VideoState.Done(mediaOf(data, value.textAt(typeField).ifEmpty { "video/mp4" }))
}
