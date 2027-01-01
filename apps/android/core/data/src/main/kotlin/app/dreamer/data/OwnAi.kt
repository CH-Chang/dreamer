package app.dreamer.data

import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.time.Duration.Companion.minutes
import kotlin.time.toJavaDuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.coroutines.executeAsync

data class OwnAiState(val hasKey: Boolean = false, val project: String = "") {
    val isReady get() = hasKey || project.isNotEmpty()
}

private val jsonType = "application/json".toMediaType()

@Singleton
class OwnAi @Inject internal constructor(
    client: OkHttpClient,
    private val sessions: SessionStore,
    private val keys: AiKeyStore,
    private val google: GoogleAccess,
    private val models: ModelRepository,
    private val json: Json,
) {
    private val client = client.newBuilder().followRedirects(false).readTimeout(5.minutes.toJavaDuration()).build()

    val state: Flow<OwnAiState> = combine(sessions.session, keys.key) { session, key ->
        OwnAiState(key != null, session?.user?.customProject.orEmpty())
    }

    suspend fun hasKey() = keys.current() != null

    suspend fun authorize() {
        if (project() != null) google.authorize(GoogleAccess.VERTEX)
    }

    suspend fun isOpen() = hasKey() || google.find(GoogleAccess.VERTEX) != null

    suspend fun text(prompt: TextPrompt): String {
        val project = project()
        if (project != null) google.authorize(GoogleAccess.VERTEX)
        val choice = fitChoice(ModelKind.Text, models.list().text, withKey = project == null)
        return readText(ask(textCall(project, choice, prompt)))
    }

    suspend fun call(kind: ArtworkKind, model: String, options: Map<String, String>, prompt: String): JsonObject {
        val choice = ModelChoice(model, options)
        return ask(
            when (kind) {
                ArtworkKind.Comic -> comicCall(project(), choice, prompt)
                ArtworkKind.Video -> videoCall(project(), choice, prompt)
            },
        )
    }

    suspend fun check(model: String, operation: String): JsonObject =
        ask(videoCheckCall(project(), model, operation))

    suspend fun checkKey(key: String? = null): List<AiFinding> {
        val tried = key ?: keys.current().orEmpty()
        requireKey(tried)
        return findingsOf(ask(modelListCall(), tried))
    }

    suspend fun checkProject(project: String): List<AiFinding> {
        requireProject(project)
        google.authorize(GoogleAccess.VERTEX)
        ask(projectCheckCall(project))
        return ModelKind.entries.map { AiFinding(it, AiReadiness.Ready) }
    }

    suspend fun saveKey(key: String) = keys.save(key)

    suspend fun forgetKey() = keys.forget()

    private suspend fun project(): String? {
        if (keys.current() != null) return null
        return sessions.current()?.user?.customProject?.ifEmpty { null } ?: throw noticeOf("請先完成 AI 設定")
    }

    private suspend fun ask(call: AiCall, trial: String? = null): JsonObject {
        val token = if (call.hasKey) null else google.require(GoogleAccess.VERTEX)
        val request = Request.Builder().url(call.url).apply {
            if (token == null) header("x-goog-api-key", trial ?: keys.current().orEmpty())
            else header("Authorization", "Bearer $token")
            call.body?.let { post(it.toString().toByteArray().toRequestBody(jsonType)) }
        }.build()
        val (status, text) = try {
            client.newCall(request).executeAsync().use {
                it.code to withContext(Dispatchers.IO) { it.body.string() }
            }
        } catch (_: IOException) {
            throw noticeOf("無法連線到 Google，請檢查網路後重試")
        }
        val answer = runCatching { json.parseToJsonElement(text).jsonObject }.getOrDefault(JsonObject(emptyMap()))
        if (status in 200..299) return answer
        if (token != null && status == 401) {
            google.forget(token)
            throw accessRequired()
        }
        throw refusalOf(status, answer, call.hasKey)
    }
}
