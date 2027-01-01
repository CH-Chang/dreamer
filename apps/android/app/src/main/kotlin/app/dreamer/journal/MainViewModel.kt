package app.dreamer.journal

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.AccountRepository
import app.dreamer.data.Connection
import app.dreamer.data.ConnectionStore
import app.dreamer.data.Loaded
import app.dreamer.data.MessageRepository
import app.dreamer.data.PreferenceStore
import app.dreamer.data.Preferences
import app.dreamer.data.PublicDreams
import app.dreamer.data.User
import app.dreamer.data.attempt
import app.dreamer.ui.Place
import coil3.ImageLoader
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.distinctUntilChangedBy
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

internal data class Opening(
    val user: User?,
    val hasExpired: Boolean,
    val preferences: Preferences,
    val connection: Connection,
)

@HiltViewModel
@OptIn(ExperimentalCoroutinesApi::class)
internal class MainViewModel @Inject constructor(
    account: AccountRepository,
    connections: ConnectionStore,
    messages: MessageRepository,
    preferences: PreferenceStore,
    publicDreams: PublicDreams,
    images: ImageLoader,
) : ViewModel() {
    val opening = combine(account.user, account.hasExpired, preferences.preferences, connections.connection, ::Opening)
        .stateIn(viewModelScope, SharingStarted.Eagerly, null)

    val unread = account.user.map { it?.id }.distinctUntilChanged()
        .flatMapLatest { if (it == null || connections.isDrive) flowOf(Loaded.Waiting) else messages.unread() }
        .map { (it as? Loaded.Ready)?.value?.total ?: 0 }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), 0)

    val link = MutableStateFlow<Place?>(null)

    init {
        viewModelScope.launch { attempt { account.refresh() } }
        viewModelScope.launch(Dispatchers.IO) {
            account.user.distinctUntilChangedBy { it?.id }.drop(1).collect {
                publicDreams.clear()
                images.memoryCache?.clear()
                images.diskCache?.clear()
            }
        }
    }
}
