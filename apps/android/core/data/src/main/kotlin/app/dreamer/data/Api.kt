package app.dreamer.data

import dagger.Lazy
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.encodeToJsonElement
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.coroutines.executeAsync

private val jsonType = "application/json".toMediaType()

@Singleton
internal class Api @Inject constructor(
    private val client: OkHttpClient,
    private val connections: ConnectionStore,
    private val drive: Lazy<Backend>,
    val json: Json,
) {
    suspend inline fun <reified T> get(path: String): T = json.decodeFromString(send(path, null))

    suspend inline fun <reified I, reified T> post(path: String, input: I): T =
        json.decodeFromString(send(path, json.encodeToString(input)))

    suspend inline fun <reified T> call(procedure: String, vararg arguments: JsonElement): T =
        post(procedure, JsonArray(arguments.toList()))

    suspend fun run(procedure: String, vararg arguments: JsonElement) {
        send(procedure, JsonArray(arguments.toList()).toString())
    }

    inline fun <reified T> argument(value: T): JsonElement = json.encodeToJsonElement(value)

    suspend fun delete(path: String, token: String) {
        execute(request(path).header("Authorization", "Bearer $token").delete().build())
    }

    suspend fun send(path: String, body: String?): String =
        if (connections.isDrive) drive.get().send(path, body)
        else execute(request(path).apply { if (body != null) post(body.toByteArray().toRequestBody(jsonType)) }.build())

    private fun request(path: String) = Request.Builder().url(connections.server.newBuilder().addPathSegments("api/$path").build())

    private suspend fun execute(request: Request): String = client.newCall(request).executeAsync().use { response ->
        val text = withContext(Dispatchers.IO) { response.body.string() }
        if (response.isSuccessful) text else throw ApiException(response.code, json.refusalOf(text))
    }
}

internal fun Json.refusalOf(text: String) =
    runCatching { decodeFromString<Refusal>(text) }.getOrDefault(Refusal())
