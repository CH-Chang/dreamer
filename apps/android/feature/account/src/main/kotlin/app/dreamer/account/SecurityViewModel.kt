package app.dreamer.account

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.AccountRepository
import app.dreamer.data.Loaded
import app.dreamer.data.PreferenceStore
import app.dreamer.data.SecondStepMethod
import app.dreamer.data.SecurityRepository
import app.dreamer.data.TotpSetup
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

private const val DEVICE = "Android"

@HiltViewModel
internal class SecurityViewModel @Inject constructor(
    private val repository: SecurityRepository,
    private val passkeys: Passkeys,
    private val account: AccountRepository,
    private val store: PreferenceStore,
) : ViewModel() {
    val security = repository.security().stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)
    val blocksScreenshots = store.preferences.map { it.blocksScreenshots }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)
    val question = repository.question
    val codes = repository.recoveryCodes
    val canUsePasskeys get() = passkeys.isAvailable

    fun reload() = repository.refresh()

    fun refuse() = repository.reply(null)

    fun forgetCodes() = repository.forgetCodes()

    suspend fun blockScreenshots(blocks: Boolean) = store.change { it.copy(blocksScreenshots = blocks) }

    suspend fun beginTotp() = repository.beginTotp()

    suspend fun finishTotp(setup: TotpSetup, code: String) = repository.finishTotp(setup, code)

    suspend fun removeTotp() {
        repository.removeTotp()
    }

    suspend fun switchTwoStep(isOn: Boolean) {
        repository.switchTwoStep(isOn)
    }

    suspend fun renewCodes() {
        repository.renewCodes()
    }

    suspend fun addPasskey(activity: Context) {
        val options = repository.beginPasskey() ?: return
        val passkey = passkeys.create(activity, options) ?: return
        repository.finishPasskey(passkey, DEVICE)
    }

    suspend fun renamePasskey(id: String, name: String) {
        repository.renamePasskey(id, name)
    }

    suspend fun removePasskey(id: String) {
        repository.removePasskey(id)
    }

    suspend fun confirm(method: SecondStepMethod, code: String) = repository.confirm(method, code)

    suspend fun confirmWithPasskey(activity: Context) {
        val passkey = passkeys.find(activity, account.passkeyOptions()) ?: return
        repository.confirmWithPasskey(passkey)
    }

    suspend fun confirmWithGoogle(activity: Context) = repository.confirmWithGoogle(passkeys.google(activity))

    override fun onCleared() = refuse()
}
