package app.dreamer.data

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private const val MAX_TEXT = 50_000
private const val MAX_BIO = 160
private const val HANDLE_LENGTH = 8
private val isoTime = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC)
private val project = Regex("^[a-z][a-z0-9-]{4,28}[a-z0-9]$")
private val driveFile = Regex("^drive://[\\w-]+$")
private val googlePicture = Regex("^https://lh\\d+\\.googleusercontent\\.com/[\\w\\-./=]+$")
private val handleSigns = ('0'..'9') + ('a'..'z')

internal fun isoOf(time: Instant): String = isoTime.format(time)

internal fun suggestedHandle() = "dream_" + String(CharArray(HANDLE_LENGTH) { handleSigns.random() })

internal fun isDriveFile(source: String) = driveFile.matches(source)

internal fun isAvatar(source: String) = source.isEmpty() || isDriveFile(source) || googlePicture.matches(source)

internal fun invalid(message: String) = noticeOf(message, 400)

internal fun notFound(label: String) = noticeOf("找不到此$label", 404)

internal fun forbidden() = noticeOf("你沒有執行此操作的權限", 403)

internal typealias Rule = (JsonElement) -> JsonElement

private fun requireString(value: JsonElement?, label: String, max: Int = MAX_TEXT): String {
    val text = (value as? JsonPrimitive)?.takeIf(JsonPrimitive::isString)?.content ?: throw invalid("${label}不正確")
    if (text.length > max) throw invalid("${label}不可超過 $max 個字")
    return text
}

internal fun requireText(value: JsonElement?, label: String): String =
    requireString(value, label).ifBlank { throw invalid("${label}不可為空") }

internal fun requireValid(value: JsonElement?, label: String, isValid: (String) -> Boolean): String =
    textOf(value).takeIf(isValid) ?: throw invalid("${label}不正確")

private fun string(label: String, max: Int = MAX_TEXT): Rule = { JsonPrimitive(requireString(it, label, max)) }

private fun filled(label: String): Rule = { JsonPrimitive(requireText(it, label)) }

private fun valid(label: String, isValid: (String) -> Boolean): Rule = { JsonPrimitive(requireValid(it, label, isValid)) }

private fun oneOf(label: String, vararg allowed: String) = valid(label) { it in allowed }

private fun texts(label: String): Rule = { value ->
    if (value !is JsonArray || value.any { (it as? JsonPrimitive)?.isString != true }) throw invalid("${label}不正確")
    if (value.toString().length > MAX_TEXT) throw invalid("${label}不可超過 $MAX_TEXT 個字")
    value
}

internal val dreamRules = mapOf(
    "kind" to oneOf("睡眠類型", "night", "nap"),
    "title" to string("標題"),
    "title_candidates" to texts("候選標題"),
    "description" to filled("夢境內容"),
    "tags" to texts("標籤"),
    "visibility" to oneOf("公開設定", "public", "private"),
)

internal val categoryRules = mapOf(
    "name" to filled("類別名稱"),
    "color" to string("顏色"),
    "icon" to string("圖示"),
)

internal val userRules = mapOf(
    "name" to filled("名稱"),
    "avatar_url" to valid("大頭照", ::isAvatar),
    "bio" to string("自我介紹", MAX_BIO),
    "default_visibility" to oneOf("預設公開設定", "public", "private"),
    "language" to oneOf("語言", "zh-TW", "en-US", "zh-CN"),
    "ai_mode" to oneOf("AI 模式", "system", "custom"),
    "custom_gcp_project_id" to valid("GCP 專案") { it.isEmpty() || project.matches(it) },
)

internal fun isProject(id: String) = project.matches(id)

internal fun Entity.patched(patch: Entity, rules: Map<String, Rule>): Entity =
    this + rules.filterKeys(patch::containsKey).mapValues { (field, rule) -> rule(patch.getValue(field)) }

internal fun requirePastDay(value: JsonElement?, now: Instant): String {
    val text = textOf(value)
    val day = runCatching { LocalDate.parse(text) }.getOrNull()?.takeIf { "$it" == text } ?: throw invalid("日期不正確")
    if (day.isAfter(now.atZone(ZoneOffset.UTC).toLocalDate().plusDays(1))) throw invalid("日期不可晚於今天")
    return text
}

internal fun changeOf(from: String, to: String) = buildJsonObject {
    put("from", from)
    put("to", to)
}

private fun loggedText(value: JsonElement?) = if (value is JsonArray) value.toString() else textOf(value)

internal fun changesBetween(before: Entity, after: Entity): JsonObject = JsonObject(
    dreamRules.keys.associateWith { loggedText(before[it]) to loggedText(after[it]) }
        .filterValues { (from, to) -> from != to }
        .mapValues { (_, change) -> changeOf(change.first, change.second) },
)

internal fun fitChanges(changes: JsonObject): JsonObject {
    var fitted = changes
    var max = MAX_TEXT / 2
    while (fitted.toString().length > MAX_TEXT) {
        val limit = max
        val cut = { text: String -> if (text.length > limit) "${text.take(limit)}…" else text }
        fitted = JsonObject(changes.mapValues { (_, change) ->
            val (from, to) = (change as JsonObject).let { it.text("from") to it.text("to") }
            changeOf(cut(from), cut(to))
        })
        max /= 2
    }
    return fitted
}

private const val STALE_MS = 30 * 60_000L
private const val KEPT_MS = 24 * 3_600_000L

internal fun Entity.settled(now: Instant): Entity {
    if (text("status") != "generating") return this
    val isWaiting = text("kind") == "video" && text("operation").let { it.isNotEmpty() && it != CLAIMED }
    val start = runCatching { Instant.parse(text("created_at")) }.getOrNull() ?: return this
    val age = now.toEpochMilli() - start.toEpochMilli()
    return if (age >= if (isWaiting) KEPT_MS else STALE_MS) this + ("status" to JsonPrimitive("failed")) else this
}
