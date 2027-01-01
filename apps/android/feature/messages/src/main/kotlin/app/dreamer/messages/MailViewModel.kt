package app.dreamer.messages

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Loaded
import app.dreamer.data.MatchRepository
import app.dreamer.data.MessageBox
import app.dreamer.data.MessageRepository
import app.dreamer.data.Unread
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.flow.stateIn

@HiltViewModel
internal class MailViewModel @Inject constructor(
    private val messages: MessageRepository,
    private val matches: MatchRepository,
) : ViewModel() {
    val unread = messages.unread().mapNotNull { (it as? Loaded.Ready)?.value }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Unread())
    val isUnmatched = matches.profile.map { it is Loaded.Ready && it.value == null }

    fun list(box: MessageBox) = messages.boxes.getValue(box)

    suspend fun watch(box: MessageBox) = messages.watch(box)

    suspend fun watchProfile() = matches.watchProfile()
}
