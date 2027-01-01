package app.dreamer.account

import android.content.Context
import androidx.lifecycle.ViewModel
import app.dreamer.data.AccountRepository
import app.dreamer.data.ApiException
import app.dreamer.data.GoogleCredential
import app.dreamer.data.Language
import app.dreamer.data.SecondStep
import app.dreamer.data.SecondStepMethod
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

internal data class Entry(
    val newcomer: GoogleCredential? = null,
    val returning: GoogleCredential? = null,
    val secondStep: SecondStep? = null,
    val notice: String? = null,
)

private val refusals = mapOf(
    "ticket_expired" to "登入已逾時，請重新登入",
    "too_many_tries" to "試了太多次。請晚點再登入，或使用通行密鑰。",
)

@HiltViewModel
internal class SignInViewModel @Inject constructor(
    private val account: AccountRepository,
    private val passkeys: Passkeys,
) : ViewModel() {
    private val entry = MutableStateFlow(Entry())

    val state = entry.asStateFlow()
    val canUsePasskeys get() = passkeys.isAvailable

    suspend fun isHandleFree(handle: String) = account.isHandleFree(handle)

    suspend fun signIn(activity: Context) {
        val credential = passkeys.google(activity)
        try {
            enter { account.signIn(credential) }
        } catch (error: ApiException) {
            when (error.reason) {
                "needs_terms" -> entry.update { it.copy(newcomer = credential) }
                "needs_consent" -> entry.update { it.copy(returning = credential) }
                else -> throw error
            }
        }
    }

    suspend fun register(credential: GoogleCredential, handle: String, language: Language) =
        enter { account.signIn(credential, handle, language, acceptedTerms = true) }

    suspend fun accept(credential: GoogleCredential) = enter { account.signIn(credential, acceptedTerms = true) }

    suspend fun signInWithPasskey(activity: Context) {
        val passkey = passkeys.find(activity, account.passkeyOptions()) ?: return
        enter { account.signInWithPasskey(passkey) }
    }

    suspend fun answer(step: SecondStep, method: SecondStepMethod, code: String) =
        answer { account.answer(step, method, code) }

    suspend fun answerWithPasskey(activity: Context, step: SecondStep) = answer {
        passkeys.find(activity, account.passkeyOptions(step))?.let { account.answerWithPasskey(step, it) }
    }

    fun decline() {
        entry.value = Entry()
    }

    private suspend fun answer(work: suspend () -> Unit) {
        try {
            enter(work)
        } catch (error: ApiException) {
            val refusal = refusals[error.reason]?.takeIf { error.status == 401 || error.status == 429 } ?: throw error
            entry.value = Entry(notice = refusal)
        }
    }

    private suspend fun enter(work: suspend () -> Unit) {
        entry.update { it.copy(notice = null) }
        try {
            work()
        } catch (error: ApiException) {
            entry.value = Entry(secondStep = error.secondStep ?: throw error)
        }
    }
}
