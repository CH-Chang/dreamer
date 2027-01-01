package app.dreamer.account

import android.app.Activity
import android.app.PendingIntent
import android.content.Intent
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts.StartIntentSenderForResult
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.AccountRepository
import app.dreamer.data.ApiException
import app.dreamer.data.GoogleAccess
import app.dreamer.data.GoogleWish
import app.dreamer.data.accessRequired
import app.dreamer.data.attempt
import app.dreamer.data.noticeOf
import app.dreamer.data.onChange
import app.dreamer.ui.LocalCapabilities
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import com.google.android.gms.tasks.Task
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.suspendCancellableCoroutine

@HiltViewModel
internal class ConsentViewModel @Inject constructor(google: GoogleAccess, account: AccountRepository, passkeys: Passkeys) :
    ViewModel() {
    val wishes = google.wishes

    init {
        account.onChange(viewModelScope) { if (account.user.first() == null) passkeys.forgetAccount() }
    }
}

@Composable
fun GoogleConsent() {
    GoogleWishes()
    StorageStep()
    AiGuideSheet()
    if (!LocalCapabilities.current.isServer) DriveNotice()
}

@Composable
internal fun GoogleWishes() {
    val activity = LocalActivity.current ?: return
    val viewModel = hiltViewModel<ConsentViewModel>()
    val answers = remember { Answers() }
    val consent = rememberLauncherForActivityResult(StartIntentSenderForResult()) { answers.give(it.data) }
    LaunchedEffect(activity, viewModel) {
        viewModel.wishes.collect { wish ->
            when (wish) {
                is GoogleWish.Authorize -> activity.fulfil(wish) { question ->
                    answers.wait { consent.launch(IntentSenderRequest.Builder(question.intentSender).build()) }
                }
                is GoogleWish.Forget -> attempt { activity.forget(wish.token) }
            }
        }
    }
}

private class Answers {
    private var awaited: CompletableDeferred<Intent?>? = null

    fun give(answer: Intent?) {
        awaited?.complete(answer)
    }

    suspend fun wait(ask: () -> Unit): Intent? {
        val answer = CompletableDeferred<Intent?>()
        awaited = answer
        ask()
        return answer.await()
    }
}

private suspend fun Activity.fulfil(wish: GoogleWish.Authorize, ask: suspend (PendingIntent) -> Intent?) {
    try {
        wish.token.complete(tokenFor(wish, ask))
    } catch (error: CancellationException) {
        wish.token.completeExceptionally(denied())
        throw error
    } catch (error: ApiException) {
        wish.token.completeExceptionally(error)
    } catch (_: Exception) {
        wish.token.completeExceptionally(noticeOf("暫時無法連接 Google，請稍後再試"))
    }
}

private suspend fun Activity.tokenFor(wish: GoogleWish.Authorize, ask: suspend (PendingIntent) -> Intent?): String {
    val client = Identity.getAuthorizationClient(this)
    val request = AuthorizationRequest.builder().setRequestedScopes(wish.scopes.map(::Scope))
    if (wish.asksAccount) request.setPrompt(AuthorizationRequest.Prompt.SELECT_ACCOUNT)
    val first = client.authorize(request.build()).result()
    val question = first.pendingIntent
    val answer = if (first.hasResolution() && question != null) {
        if (wish.isSilent) throw accessRequired()
        val given = ask(question)
        try {
            client.getAuthorizationResultFromIntent(given)
        } catch (_: com.google.android.gms.common.api.ApiException) {
            throw denied()
        }
    } else first
    return answer.tokenWith(wish.scopes) ?: throw if (wish.isSilent) accessRequired() else denied()
}

private fun AuthorizationResult.tokenWith(scopes: List<String>) = accessToken?.takeIf { grantedScopes.containsAll(scopes) }

private fun denied() = noticeOf("需要同意 Google 授權才能繼續")

private suspend fun Activity.forget(token: String) =
    Identity.getAuthorizationClient(this).clearToken(ClearTokenRequest.builder().setToken(token).build()).result()

private suspend fun <T> Task<T>.result(): T = suspendCancellableCoroutine { waiting ->
    addOnSuccessListener { waiting.resume(it) }
    addOnFailureListener { waiting.resumeWithException(it) }
}
