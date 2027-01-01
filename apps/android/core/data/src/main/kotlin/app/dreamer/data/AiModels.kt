package app.dreamer.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class ModelKind {
    @SerialName("text") Text,
    @SerialName("comic") Comic,
    @SerialName("video") Video,
}

@Serializable
data class ModelChoice(val model: String, val options: Map<String, String> = emptyMap())

internal enum class ModelApi { Generate, Veo, Interactions }

class Model internal constructor(
    val id: String,
    val kind: ModelKind,
    val name: String,
    val description: String,
    val options: Map<String, List<String>> = emptyMap(),
    val defaults: Map<String, String> = emptyMap(),
    val withKey: Boolean = true,
    internal val api: ModelApi = ModelApi.Generate,
    internal val location: String = "global",
)

private val ratios = listOf("16:9", "9:16")
private val comicOptions = mapOf(
    "size" to listOf("1K", "2K", "4K"),
    "ratio" to listOf("auto", "1:1", "3:4", "4:3", "9:16", "16:9"),
)
private val comicDefaults = mapOf("size" to "1K", "ratio" to "auto")
private val videoDefaults = mapOf("seconds" to "8", "resolution" to "720p", "ratio" to "16:9")
private val veoOptions = mapOf(
    "seconds" to listOf("4", "6", "8"),
    "resolution" to listOf("720p", "1080p"),
    "ratio" to ratios,
    "sound" to listOf("on", "off"),
)

private fun text(id: String, name: String, description: String, withKey: Boolean = true) =
    Model(id, ModelKind.Text, name, description, withKey = withKey)

private fun comic(id: String, name: String, description: String, options: Map<String, List<String>> = comicOptions) =
    Model(id, ModelKind.Comic, name, description, options, comicDefaults)

private fun veo(id: String, name: String, description: String) = Model(
    id, ModelKind.Video, name, description, veoOptions, videoDefaults + ("sound" to "on"),
    withKey = false, api = ModelApi.Veo, location = "us-central1",
)

val aiModels = listOf(
    text("gemini-3.5-flash", "Gemini 3.5 Flash", "品質與速度均衡", withKey = false),
    text("gemini-3.8-flash", "Gemini 3.8 Flash", "理解力最好，用量可能較高"),
    text("gemini-3.5-flash-lite", "Gemini 3.5 Flash-Lite", "反應快，費用低"),
    text("gemini-3.1-flash-lite", "Gemini 3.1 Flash-Lite", "適合大量使用，節省費用"),
    comic("gemini-3.1-flash-image", "Nano Banana 2", "品質與費用均衡"),
    comic("gemini-nano-banana-3", "Nano Banana 3", "最新的旗艦，畫面最細緻"),
    comic("gemini-nano-banana-2.1", "Nano Banana 2.1", "較新，品質與費用均衡"),
    comic("gemini-3-pro-image", "Nano Banana Pro", "擅長複雜的畫面"),
    comic(
        "gemini-3.1-flash-lite-image", "Nano Banana 2 Lite", "速度最快，只有 1K",
        comicOptions + ("size" to listOf("1K")),
    ),
    veo("veo-3.1-fast-generate-001", "Veo 3.1 Fast", "製作較快，2027 年 5 月起可能停用"),
    veo("veo-3.1-generate-001", "Veo 3.1", "畫質較好，2027 年 5 月起可能停用"),
    Model(
        "gemini-omni-1.2-flash", ModelKind.Video, "Gemini Omni 1.2 Flash", "Veo 的後繼，最長 15 秒，一律有聲音",
        mapOf(
            "seconds" to listOf("4", "6", "8", "10", "15"),
            "resolution" to listOf("360p", "720p", "1080p"),
            "ratio" to ratios,
        ),
        videoDefaults, api = ModelApi.Interactions,
    ),
)

fun modelsFor(kind: ModelKind, withKey: Boolean = false) =
    aiModels.filter { it.kind == kind && (it.withKey || !withKey) }

fun findModel(kind: ModelKind, id: String? = null, withKey: Boolean = false) =
    modelsFor(kind, withKey).let { models -> models.find { it.id == id } ?: models.first() }

fun fitChoice(kind: ModelKind, choice: ModelChoice?, withKey: Boolean = false): ModelChoice {
    val model = findModel(kind, choice?.model, withKey)
    val options = model.options.mapValues { (option, allowed) ->
        choice?.options?.get(option)?.takeIf { it in allowed } ?: model.defaults.getValue(option)
    }
    return ModelChoice(model.id, options)
}
