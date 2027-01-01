package app.dreamer.account

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.AccountRepository
import app.dreamer.data.AiFinding
import app.dreamer.data.AiGuide
import app.dreamer.data.AiMode
import app.dreamer.data.AiPath
import app.dreamer.data.GooglePage
import app.dreamer.data.OwnAi
import app.dreamer.data.SavedAiGuide
import app.dreamer.data.UserPatch
import app.dreamer.data.googlePage
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@HiltViewModel
internal class AiGuideViewModel @Inject constructor(
    private val guide: AiGuide,
    private val own: OwnAi,
    private val account: AccountRepository,
) : ViewModel() {
    private val found = MutableStateFlow<List<AiFinding>?>(null)
    private val remedy = MutableStateFlow<GooglePage?>(null)

    val isOpen = guide.isOpen
    val place = guide.place.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), SavedAiGuide())
    val findings = found.asStateFlow()
    val page = remedy.asStateFlow()

    fun go(path: AiPath) {
        remedy.value = null
        viewModelScope.launch { guide.go(path) }
    }

    fun close() {
        if (found.value != null) finish() else guide.close()
    }

    fun finish() {
        found.value = null
        viewModelScope.launch { guide.finish() }
    }

    suspend fun rememberProject(project: String) = guide.rememberProject(project)

    suspend fun useKey(key: String) = check {
        own.checkKey(key).also {
            if (account.user.first()?.aiMode != AiMode.Custom) account.update(UserPatch(aiMode = AiMode.Custom))
            own.saveKey(key)
        }
    }

    suspend fun useProject(project: String) = check {
        own.checkProject(project).also {
            account.update(UserPatch(aiMode = AiMode.Custom, customProject = project))
            own.forgetKey()
        }
    }

    private suspend fun check(work: suspend () -> List<AiFinding>) {
        remedy.value = null
        try {
            found.value = work()
        } catch (error: Exception) {
            remedy.value = error.googlePage
            throw error
        }
    }
}
