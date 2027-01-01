package app.dreamer.data

import dagger.Lazy
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.time.Duration.Companion.days
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import okhttp3.HttpUrl

@Serializable
private data class Nonce(val nonce: String)

@Serializable
private data class Config(val googleClientId: String)

@Serializable
private data class SignInInput(
    val provider: String,
    val credential: String,
    val nonce: String,
    val handle: String? = null,
    val language: Language? = null,
    val acceptedTerms: Boolean? = null,
    val bearer: Boolean = true,
)

@Serializable
private data class SecondStepInput(
    val ticket: String,
    val method: SecondStepMethod,
    val code: String? = null,
    val passkey: JsonElement? = null,
    val bearer: Boolean = true,
)

@Serializable
private data class PasskeyInput(val passkey: JsonElement, val bearer: Boolean = true)

@Serializable
private data class ChallengeInput(val ticket: String? = null)

@Serializable
private data class PasskeyChallenge(val options: JsonObject)

@Serializable
private data class Keys(val token: String, val signingKey: String)

@Serializable
private data class Welcome(val user: User, val token: String, val signingKey: String)

data class GoogleChallenge(val clientId: String, val nonce: String, val boundNonce: String)

data class GoogleCredential(val idToken: String, val nonce: String)

@Serializable
data class UserPatch(
    val handle: String? = null,
    val name: String? = null,
    val bio: String? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    @SerialName("default_visibility") val defaultVisibility: Visibility? = null,
    val language: Language? = null,
    @SerialName("ai_mode") val aiMode: AiMode? = null,
    @SerialName("custom_gcp_project_id") val customProject: String? = null,
)

@Serializable
data class Identity(val id: String, val provider: String, val email: String = "")

private val pretty = Json { prettyPrint = true }
private val renewAfter = 1.days.inWholeMilliseconds

@Singleton
class AccountRepository @Inject internal constructor(
    private val api: Api,
    private val sessions: SessionStore,
    private val connections: ConnectionStore,
    private val drive: Lazy<DriveSession>,
    private val drafts: DraftStore,
    private val aiKeys: AiKeyStore,
    private val dreams: DreamRepository,
    private val publicDreams: PublicDreams,
    scope: CoroutineScope,
) {
    val user: Flow<User?> = sessions.session.map { it?.user }.distinctUntilChanged()
    val hasExpired = sessions.isExpired

    init {
        scope.launch {
            user.map { it?.id }.distinctUntilChanged().drop(1).collect {
                publicDreams.clear()
                dreams.refresh()
            }
        }
    }

    suspend fun challenge(): GoogleChallenge {
        val (clientId) = api.get<Config>("config")
        val (nonce) = api.get<Nonce>("session/nonce")
        return GoogleChallenge(clientId, nonce, boundNonce(connections.address, nonce))
    }

    suspend fun signIn(
        credential: GoogleCredential,
        handle: String? = null,
        language: Language? = null,
        acceptedTerms: Boolean? = null,
    ) = open(
        api.post("session", SignInInput("google", credential.idToken, credential.nonce, handle, language, acceptedTerms)),
    )

    suspend fun connectDrive(language: Language, replacesTrashed: Boolean = false, acceptedTerms: Boolean = false) =
        drive.get().connect(language, replacesTrashed, acceptedTerms)

    suspend fun reconnectDrive() {
        drive.get().reconnect()
        dreams.refresh()
    }

    suspend fun answer(step: SecondStep, method: SecondStepMethod, code: String) =
        open(api.post("session/second", SecondStepInput(step.ticket, method, code)))

    suspend fun passkeyOptions(step: SecondStep? = null) =
        api.post<ChallengeInput, PasskeyChallenge>("passkeys/challenge", ChallengeInput(step?.ticket)).options.toString()

    suspend fun signInWithPasskey(passkey: String) =
        open(api.post("session/passkey", PasskeyInput(api.json.parseToJsonElement(passkey))))

    suspend fun answerWithPasskey(step: SecondStep, passkey: String) {
        val input = SecondStepInput(step.ticket, SecondStepMethod.Passkey, passkey = api.json.parseToJsonElement(passkey))
        open(api.post("session/second", input))
    }

    suspend fun isHandleFree(handle: String): Boolean = api.call("users/isHandleFree", api.argument(handle))

    suspend fun identities(): List<Identity> = api.call("users/listIdentities")

    suspend fun update(patch: UserPatch) {
        sessions.updateUser(api.call("users/update", api.argument(patch)))
        dreams.refresh()
    }

    suspend fun export(): String = pretty.encodeToString(api.call<JsonElement>("users/exportData"))

    suspend fun checkServer() {
        api.send("health", null)
    }

    suspend fun signOutEverywhere() {
        api.run("session/end-all")
        signOut()
    }

    suspend fun deleteAccount(confirmation: String? = null) {
        val handle = api.argument(sessions.current()?.user?.handle)
        if (confirmation == null) api.run("users/deleteAccount", handle)
        else api.run("users/deleteAccount", handle, api.argument(confirmation))
        signOut()
    }

    suspend fun refresh() {
        val session = sessions.current() ?: return
        if (connections.isDrive) return drive.get().restore()
        val user = api.call<User?>("users/profile") ?: return sessions.close(session.token, isExpired = true)
        sessions.updateUser(user)
        if (System.currentTimeMillis() - session.issuedAt < renewAfter) return
        attempt {
            val (token, signingKey) = api.post<JsonArray, Keys>("session/renew", JsonArray(emptyList()))
            sessions.open(user, token, signingKey)
        }
    }

    suspend fun changeConnection() {
        signOut(keepsDrafts = true)
        connections.disconnect()
        publicDreams.clear()
    }

    suspend fun signOut(keepsDrafts: Boolean = false) {
        withContext(NonCancellable) {
            if (connections.isDrive) drive.get().close()
            val session = sessions.current() ?: return@withContext
            sessions.close(session.token)
            if (!keepsDrafts) drafts.clear(session.user.id)
            aiKeys.forget()
            if (!connections.isDrive) attempt { api.delete("session", session.token) }
        }
    }

    private suspend fun open(welcome: Welcome) = sessions.open(welcome.user, welcome.token, welcome.signingKey)
}

internal val HttpUrl.origin get() = newBuilder().encodedPath("/").build().toString().removeSuffix("/")
