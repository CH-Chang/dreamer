package app.dreamer.data

import javax.inject.Inject
import javax.inject.Singleton
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.Serializable

@Serializable
private data class TitlesInput(val description: String)

@Serializable
private data class Titles(val titles: List<String>)

@Serializable
private data class Polished(val text: String)

private val namingTimeout = 10.seconds

@Singleton
class TextAi @Inject internal constructor(
    private val api: Api,
    private val own: OwnAi,
    private val sessions: SessionStore,
) {
    suspend fun titles(description: String): List<String> {
        if (!isCustom()) return api.post<TitlesInput, Titles>("ai/titles", TitlesInput(description)).titles
        return readTitles(own.text(titlePrompt(description))).ifEmpty { throw noAnswer() }
    }

    suspend fun polish(text: String): String {
        if (!isCustom()) return api.post<Polished, Polished>("ai/polish", Polished(text)).text
        return own.text(polishPrompt(text)).ifEmpty { throw noAnswer() }
    }

    suspend fun titlesQuietly(description: String): List<String> {
        if (isCustom() && !own.isOpen()) return emptyList()
        val titles = withTimeoutOrNull(namingTimeout) { attempt { titles(description) } }
        return (titles as? Loaded.Ready)?.value.orEmpty()
    }

    private suspend fun isCustom() = sessions.current()?.user?.aiMode == AiMode.Custom

    private fun noAnswer() = noticeOf("AI 沒有回傳內容，請再試一次")
}
