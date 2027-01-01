package app.dreamer.data

import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

@Serializable
data class Passkey(
    val id: String,
    val name: String,
    @SerialName("created_at") val createdAt: String,
    @SerialName("used_at") val usedAt: String = "",
)

@Serializable
data class Security(
    val twoStep: Boolean,
    val totp: Boolean,
    val recoveryCodesLeft: Int,
    val passkeys: List<Passkey>,
) {
    val hasMethod get() = totp || passkeys.isNotEmpty()
    val isLastMethod get() = twoStep && (if (totp) 1 else 0) + passkeys.size == 1
    val methods get() = buildList {
        if (passkeys.isNotEmpty()) add(SecondStepMethod.Passkey)
        if (totp) add(SecondStepMethod.Totp)
        if (recoveryCodesLeft > 0) add(SecondStepMethod.Recovery)
    }
}

@Serializable
data class TotpSetup(val secret: String, val uri: String, val pending: String)

@Serializable
private data class Changed(val security: Security, val recoveryCodes: List<String>? = null)

@Serializable
private data class Confirmation(val confirmation: String)

@Serializable
private data class Creation(val options: JsonObject)

data class RecoveryCodes(val shown: List<String>? = null, val isUnseen: Boolean = false)

private const val UNCONFIRMED = "needs_confirmation"

@Singleton
class SecurityRepository @Inject internal constructor(
    private val api: Api,
    private val account: AccountRepository,
    private val sessions: SessionStore,
    private val scope: CoroutineScope,
    private val connectivity: Connectivity,
) {
    private val revision = MutableStateFlow(0)
    private val asked = MutableStateFlow<CompletableDeferred<String?>?>(null)
    private val codes = MutableStateFlow(RecoveryCodes())
    private var confirmation: String? = null

    val question = asked.asStateFlow()
    val recoveryCodes = codes.asStateFlow()

    init {
        scope.launch {
            account.user.map { it?.id }.distinctUntilChanged().collect {
                reply(null)
                codes.value = RecoveryCodes(isUnseen = sessions.hasUnseenCodes())
            }
        }
    }

    fun security(): Flow<Loaded<Security>> = merge(revision, connectivity.restored).load { api.post("security/read", JsonObject(emptyMap())) }

    fun refresh() = revision.update { it + 1 }

    fun reply(given: String?) {
        confirmation = given
        asked.value?.complete(given)
        asked.value = null
    }

    fun forgetCodes() {
        codes.value = RecoveryCodes()
        scope.launch { sessions.markCodes(false) }
    }

    suspend fun confirm(method: SecondStepMethod, code: String) = confirm {
        put("method", api.argument(method))
        put("code", code)
    }

    suspend fun confirmWithPasskey(passkey: String) = confirm {
        put("method", "passkey")
        put("passkey", api.json.parseToJsonElement(passkey))
    }

    suspend fun confirmWithGoogle(credential: GoogleCredential) = confirm {
        put("method", "google")
        put("credential", credential.idToken)
        put("nonce", credential.nonce)
    }

    suspend fun beginTotp(): TotpSetup? = confirmed("totp/begin")

    suspend fun finishTotp(setup: TotpSetup, code: String) = changeForCodes("totp/finish") {
        put("pending", setup.pending)
        put("code", code)
    }

    suspend fun removeTotp() = view(confirmed("totp/remove"))

    suspend fun beginPasskey(): String? = confirmed<Creation>("passkeys/begin")?.options?.toString()

    suspend fun finishPasskey(passkey: String, name: String) = settle(
        confirmed<Changed>("passkeys/finish") {
            put("passkey", api.json.parseToJsonElement(passkey))
            put("name", name)
        },
    )

    suspend fun renamePasskey(id: String, name: String) = view(
        ask<Security>("passkeys/rename") {
            put("id", id)
            put("name", name)
        },
    )

    suspend fun removePasskey(id: String) = view(confirmed("passkeys/remove") { put("id", id) })

    suspend fun switchTwoStep(isOn: Boolean) =
        if (isOn) changeForCodes("two-step") { put("on", true) } else settle(confirmed<Changed>("two-step") { put("on", false) })

    suspend fun renewCodes() = changeForCodes("recovery-codes")

    suspend fun deleteAccount() {
        try {
            account.deleteAccount()
        } catch (error: ApiException) {
            if (error.reason != UNCONFIRMED) throw error
            withConfirmation { account.deleteAccount(it) }
        }
    }

    private suspend fun confirm(answer: JsonObjectBuilder.() -> Unit) {
        val given = ask<Confirmation>("confirm", answer).confirmation
        refresh()
        reply(given)
    }

    private fun view(security: Security?) = security != null

    private fun settle(changed: Changed?): Boolean {
        refresh()
        changed?.recoveryCodes?.let { shown -> codes.update { it.copy(shown = shown) } }
        return changed != null
    }

    private suspend fun changeForCodes(path: String, input: JsonObjectBuilder.() -> Unit = {}) = settle(
        withConfirmation { given ->
            expectCodes {
                ask(path) {
                    input()
                    put("confirmation", given)
                }
            }
        },
    )

    private suspend fun expectCodes(ask: suspend () -> Changed): Changed {
        val wereUnseen = sessions.hasUnseenCodes()
        sessions.markCodes(true)
        try {
            val answer = ask()
            if (answer.recoveryCodes == null) sessions.markCodes(wereUnseen)
            return answer
        } catch (error: Throwable) {
            if (error is ApiException) sessions.markCodes(wereUnseen) else codes.update { it.copy(isUnseen = true) }
            throw error
        }
    }

    private suspend inline fun <reified T> confirmed(path: String, crossinline input: JsonObjectBuilder.() -> Unit = {}): T? =
        withConfirmation { given ->
            ask<T>(path) {
                input()
                put("confirmation", given)
            }
        }

    private suspend inline fun <reified T> ask(path: String, input: JsonObjectBuilder.() -> Unit): T = try {
        api.post("security/$path", buildJsonObject(input))
    } finally {
        refresh()
    }

    private suspend fun <T> withConfirmation(change: suspend (String) -> T): T? {
        confirmation?.let { given ->
            try {
                return change(given)
            } catch (error: ApiException) {
                if (error.reason != UNCONFIRMED) throw error
                confirmation = null
            }
        }
        reply(null)
        val question = CompletableDeferred<String?>()
        asked.value = question
        return question.await()?.let { change(it) }
    }
}
