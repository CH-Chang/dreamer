package app.dreamer.account

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.AccountRepository
import app.dreamer.data.DriveFolders
import app.dreamer.data.FolderLayout
import app.dreamer.data.GoogleAccess
import app.dreamer.data.Loaded
import app.dreamer.data.MediaFolder
import app.dreamer.data.attempt
import app.dreamer.data.onChange
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

internal data class Storage(val isGranted: Boolean = false, val folders: Loaded<List<MediaFolder>> = Loaded.Waiting)

internal val List<MediaFolder>.isUnanswered get() = all { it.chosenAt.isEmpty() }

@Singleton
internal class FolderState @Inject constructor() {
    val folders = MutableStateFlow<Loaded<List<MediaFolder>>>(Loaded.Waiting)
    val isAnswered = MutableStateFlow(false)
}

@HiltViewModel
internal class StorageViewModel @Inject constructor(
    private val google: GoogleAccess,
    private val drive: DriveFolders,
    private val state: FolderState,
    account: AccountRepository,
) : ViewModel() {
    val storage = combine(google.hasDrive, state.folders, ::Storage)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Storage())
    val isAnswered = state.isAnswered.asStateFlow()
    val replacedBy = drive.replacedBy

    init {
        account.onChange(viewModelScope) {
            state.folders.value = Loaded.Waiting
            state.isAnswered.value = false
        }
        viewModelScope.launch {
            google.hasDrive.distinctUntilChanged().collect { if (it) load() }
        }
    }

    fun reload() {
        viewModelScope.launch { load() }
    }

    fun forgetReplacement() = drive.forgetReplacement()

    suspend fun connect() = google.authorize(GoogleAccess.DRIVE)

    suspend fun rename(id: String, name: String) = change { drive.change(id, name = name) }

    suspend fun arrange(id: String, layout: FolderLayout) = change { drive.change(id, layout = layout) }

    suspend fun switchTo(id: String) = change { drive.switchTo(id) }

    suspend fun startNew(name: String, layout: FolderLayout) = change { drive.startNew(name, layout) }

    suspend fun answer(name: String, layout: FolderLayout) {
        change { drive.saveFirstChoice(name, layout) }
        state.isAnswered.value = true
    }

    fun skip(name: String) {
        state.isAnswered.value = true
        viewModelScope.launch { attempt { change { drive.saveFirstChoice(name, FolderLayout.Together) } } }
    }

    private suspend fun change(work: suspend () -> Unit) {
        google.authorize(GoogleAccess.DRIVE)
        work()
        state.folders.value = Loaded.Ready(drive.list())
    }

    private suspend fun load() {
        state.folders.value = attempt { drive.list() }
    }
}
