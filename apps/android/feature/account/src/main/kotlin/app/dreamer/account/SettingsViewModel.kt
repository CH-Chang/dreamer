package app.dreamer.account

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.paging.cachedIn
import app.dreamer.data.AccountRepository
import app.dreamer.data.AiGuide
import app.dreamer.data.AiPath
import app.dreamer.data.Circle
import app.dreamer.data.Identity
import app.dreamer.data.InterfaceStore
import app.dreamer.data.Loaded
import app.dreamer.data.OwnAi
import app.dreamer.data.OwnAiState
import app.dreamer.data.PeopleRepository
import app.dreamer.data.PreferenceStore
import app.dreamer.data.Preferences
import app.dreamer.data.SecurityRepository
import app.dreamer.data.UserPatch
import app.dreamer.data.load
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

@HiltViewModel
@OptIn(ExperimentalCoroutinesApi::class)
internal class SettingsViewModel @Inject constructor(
    private val account: AccountRepository,
    private val security: SecurityRepository,
    private val store: PreferenceStore,
    private val own: OwnAi,
    private val guide: AiGuide,
    val interfaces: InterfaceStore,
    people: PeopleRepository,
) : ViewModel() {
    private val revision = MutableStateFlow(0)

    val preferences = store.preferences.kept(Preferences())
    val ownAi = own.state.kept(OwnAiState())
    val identities = revision.load { account.identities() }.kept<Loaded<List<Identity>>>(Loaded.Waiting)
    val blocked = account.user.mapNotNull { it?.handle }.distinctUntilChanged()
        .flatMapLatest { people.circle(Circle.Blocked, it) }
        .cachedIn(viewModelScope)

    fun reloadIdentities() = revision.update { it + 1 }

    fun prefer(change: (Preferences) -> Preferences) {
        viewModelScope.launch { store.change(change) }
    }

    fun openGuide(path: AiPath? = null) {
        viewModelScope.launch { guide.open(path) }
    }

    suspend fun update(patch: UserPatch) = account.update(patch)

    suspend fun testAi(state: OwnAiState) = if (state.hasKey) own.checkKey() else own.checkProject(state.project)

    suspend fun removeAi(state: OwnAiState) =
        if (state.hasKey) own.forgetKey() else account.update(UserPatch(customProject = ""))

    suspend fun checkServer() = account.checkServer()

    suspend fun export() = account.export()

    suspend fun signOutEverywhere() = account.signOutEverywhere()

    suspend fun deleteAccount() = security.deleteAccount()

    private fun <T> Flow<T>.kept(initial: T) = stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), initial)
}
