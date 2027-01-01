package app.dreamer.data

import android.net.Uri
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

private const val HOST = "aiplatform.googleapis.com"
private const val GEMINI = "https://generativelanguage.googleapis.com/v1beta"

data class TextPrompt(val prompt: String, val system: String)

internal class AiCall(val url: String, val body: JsonObject? = null) {
    val hasKey get() = url.startsWith("$GEMINI/")
}

private val artworkStyles = mapOf(
    ArtworkKind.Comic to mapOf(
        Language.Taiwan to "夢境連環漫畫插畫風格：",
        Language.China to "梦境连环漫画插画风格：",
        Language.English to "Dream comic illustration style: ",
    ),
    ArtworkKind.Video to mapOf(
        Language.Taiwan to "夢境般唯美電影鏡頭場景：",
        Language.China to "夢境般唯美電影鏡頭場景：",
        Language.English to "Dream-like cinematic scene: ",
    ),
)

fun artworkPrompt(kind: ArtworkKind, description: String, language: Language) =
    artworkStyles.getValue(kind).getValue(language) + description

internal fun titlePrompt(description: String) = TextPrompt(
    "請根據以下夢境內容的語言，產生 3 個與該語言相同、簡短且富有詩意或吸引人的夢境標題，每行一個標題，不要有編號或額外說明：\n$description",
    "你是一個夢境解析與命名大師。請偵測夢境描述的語言，並以完全相同的語言輸出 3 行標題。",
)

internal fun polishPrompt(text: String) = TextPrompt(
    text.trim(),
    "你是一個夢境日記的編輯助手。請潤飾以下夢境內文，保持原意、改善流暢度與可讀性，使用繁體中文。只回傳潤飾後的內文。",
)

private fun modelCall(project: String?, model: Model, method: String, body: JsonObjectBuilder.() -> Unit): AiCall {
    val content = buildJsonObject(body)
    if (project == null) return AiCall("$GEMINI/models/${model.id}:$method", content)
    val host = if (model.location == "global") HOST else "${model.location}-$HOST"
    val path = "projects/$project/locations/${model.location}/publishers/google/models/${model.id}"
    return AiCall("https://$host/v1/$path:$method", content)
}

private fun interactionCall(project: String?, model: Model, path: String = "", body: JsonObject? = null): AiCall {
    val base = if (project == null) GEMINI else "https://$HOST/v1beta1/projects/$project/locations/${model.location}"
    return AiCall("$base/interactions$path", body)
}

private fun JsonObjectBuilder.putUserText(text: String) = putJsonArray("contents") {
    addJsonObject {
        put("role", "user")
        putJsonArray("parts") { addJsonObject { put("text", text) } }
    }
}

internal fun textCall(project: String?, choice: ModelChoice, text: TextPrompt) =
    modelCall(project, findModel(ModelKind.Text, choice.model), "generateContent") {
        putUserText(text.prompt)
        putJsonObject("systemInstruction") {
            putJsonArray("parts") { addJsonObject { put("text", text.system) } }
        }
    }

internal fun modelListCall() = AiCall("$GEMINI/models?pageSize=1000")

internal fun projectCheckCall(project: String) =
    modelCall(project, findModel(ModelKind.Text), "countTokens") { putUserText("夢") }

internal fun comicCall(project: String?, choice: ModelChoice, prompt: String) =
    modelCall(project, findModel(ModelKind.Comic, choice.model), "generateContent") {
        putUserText(prompt)
        putJsonObject("generationConfig") {
            putJsonArray("responseModalities") {
                add("TEXT")
                add("IMAGE")
            }
            putJsonObject("imageConfig") {
                choice.options["size"]?.let { put("imageSize", it) }
                choice.options["ratio"]?.takeIf { it != "auto" }?.let { put("aspectRatio", it) }
            }
        }
    }

internal fun videoCall(project: String?, choice: ModelChoice, prompt: String): AiCall {
    val model = findModel(ModelKind.Video, choice.model)
    val seconds = choice.options.getValue("seconds")
    val resolution = choice.options["resolution"]
    val ratio = choice.options["ratio"]
    if (model.api == ModelApi.Veo) return modelCall(project, model, "predictLongRunning") {
        putJsonArray("instances") { addJsonObject { put("prompt", prompt) } }
        putJsonObject("parameters") {
            put("aspectRatio", ratio)
            put("resolution", resolution)
            put("durationSeconds", seconds.toInt())
            put("generateAudio", choice.options["sound"] == "on")
            put("sampleCount", 1)
        }
    }
    val body = buildJsonObject {
        put("model", model.id)
        put("background", true)
        putJsonArray("input") {
            addJsonObject {
                put("type", "text")
                put("text", prompt)
            }
        }
        putJsonArray("response_format") {
            addJsonObject {
                put("type", "video")
                put("delivery", if (project == null && resolution == "1080p") "uri" else "inline")
                put("aspect_ratio", ratio)
                put("resolution", resolution)
                put("duration", "${seconds}s")
            }
        }
        putJsonObject("generation_config") {
            putJsonObject("video_config") { put("task", "text_to_video") }
        }
    }
    return interactionCall(project, model, body = body)
}

internal fun videoCheckCall(project: String?, id: String, operation: String): AiCall {
    val model = findModel(ModelKind.Video, id)
    if (model.api != ModelApi.Veo) return interactionCall(project, model, "/${Uri.encode(operation)}")
    return modelCall(project, model, "fetchPredictOperation") { put("operationName", operation) }
}
