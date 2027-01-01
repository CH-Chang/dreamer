package app.dreamer.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement

enum class AiReadiness { Ready, Billing, Missing }

data class AiFinding(val kind: ModelKind, val state: AiReadiness)

private val keyShape = Regex("[!-~]{20,}")
private val projectShape = Regex("[a-z][a-z0-9-]{4,28}[a-z0-9]")

internal fun requireKey(key: String) {
    if (!keyShape.matches(key)) {
        throw noticeOf("這不像完整的金鑰，請到 Google AI Studio 重新複製整串。", 400, GooglePage.Keys.name)
    }
}

internal fun requireProject(project: String) {
    if (!projectShape.matches(project)) {
        throw noticeOf("專案 ID 的格式不正確。它不是專案名稱，也不是編號。", 400, GooglePage.ProjectId.name)
    }
}

internal fun findingsOf(answer: JsonElement): List<AiFinding> {
    val listed = (answer.at("models") as? JsonArray).orEmpty()
        .mapTo(HashSet()) { it.textAt("name").removePrefix("models/") }
    return ModelKind.entries.map { kind ->
        val isListed = modelsFor(kind, withKey = true).any { it.id in listed }
        val state = when {
            !isListed -> AiReadiness.Missing
            kind == ModelKind.Text -> AiReadiness.Ready
            else -> AiReadiness.Billing
        }
        AiFinding(kind, state)
    }
}
