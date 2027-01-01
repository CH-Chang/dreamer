package app.dreamer.data

import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray

internal fun interface Backend {
    suspend fun send(path: String, body: String?): String
}

private const val TOKEN = "drive"
private const val TRASHED = "diary_trashed"

val Throwable.asksForConsent get() = this is ApiException && (reason == "needs_terms" || reason == "needs_consent")

val Throwable.isDiaryTrashed get() = this is ApiException && reason == TRASHED

@Singleton
internal class DriveSession @Inject constructor(
    private val client: DriveClient,
    private val google: GoogleAccess,
    private val sessions: SessionStore,
    private val connections: ConnectionStore,
    private val own: OwnAi,
    private val guide: AiGuide,
    private val json: Json,
) : Backend {
    private val turn = Mutex()
    @Volatile private var diary: Diary? = null

    override suspend fun send(path: String, body: String?): String = when (path) {
        "config" -> "{}"
        "health" -> """{"ok":true}"""
        else -> {
            val arguments = body?.let(json::parseToJsonElement) ?: JsonArray(emptyList())
            current().call(path, arguments.jsonArray).toString()
        }
    }

    suspend fun connect(language: Language, replacesTrashed: Boolean, acceptedTerms: Boolean) {
        google.authorize(GoogleAccess.DRIVE)
        turn.withLock { open(language, replacesTrashed, acceptedTerms) }
    }

    suspend fun reconnect() = google.authorize(GoogleAccess.DRIVE)

    suspend fun restore() {
        current()
    }

    suspend fun markLost(source: String) = current().markLost(source)

    suspend fun close() {
        turn.withLock {
            diary = null
            client.forgetAccount()
        }
        connections.closeDrive()
        guide.finish()
    }

    private suspend fun current(): Diary = diary ?: turn.withLock {
        diary ?: try {
            if (sessions.current() == null) throw noticeOf("請先登入", 401)
            open()
        } catch (error: ApiException) {
            if (error.needsGoogleAccess || error.asksForConsent) sessions.close(TOKEN)
            throw error
        }
    }

    private suspend fun open(
        language: Language = Language.Taiwan,
        replacesTrashed: Boolean = false,
        acceptedTerms: Boolean = false,
    ): Diary {
        client.forgetAccount()
        val found = client.findSpreadsheet()
        if (found?.trashed == true && !replacesTrashed) {
            throw noticeOf("試算表「夢貘日記」在 Google 雲端硬碟的垃圾桶裡。請先還原它再重試，或建立新的日記。", reason = TRASHED)
        }
        val existing = found?.takeUnless(FoundSpreadsheet::trashed)?.id
        if (existing == null && !acceptedTerms) throw needsConsent("needs_terms")
        val store = SheetStore(Spreadsheet(client, existing ?: client.createSpreadsheet()))
        store.prepare()
        val user = json.decodeFromJsonElement<User>(JsonObject(store.signIn(client.account(), language.tag, acceptedTerms)))
        val opened = Diary(store, user.id, hasFile = client::hasFile)
        diary = opened
        connections.report(null)
        if (user.customProject.isNotEmpty() || own.hasKey()) connections.finishAiOffer()
        if (sessions.current()?.user?.id == user.id) sessions.updateUser(user) else withContext(NonCancellable) {
            sessions.open(user, TOKEN, "${UUID.randomUUID()}")
            sessions.rememberGoogle()
        }
        return opened
    }
}
