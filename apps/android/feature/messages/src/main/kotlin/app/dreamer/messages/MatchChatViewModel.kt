package app.dreamer.messages

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Action
import app.dreamer.data.Loaded
import app.dreamer.data.MatchChat
import app.dreamer.data.MatchRepository
import app.dreamer.data.PeopleRepository
import app.dreamer.data.Talks
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

@HiltViewModel(assistedFactory = MatchChatViewModel.Factory::class)
internal class MatchChatViewModel @AssistedInject constructor(
    private val matches: MatchRepository,
    private val people: PeopleRepository,
    private val talks: Talks,
    models: TalkModels,
    @Assisted private val code: String,
) : ViewModel() {
    val model = models.create(talks.stranger(code), viewModelScope, "認出彼此後才能傳檔案")

    val hasFailed = model.outbox.items.map { items -> items.any { it.talk.key == model.talk.key && it.phase == Phase.Failed } }

    fun action() = Action(viewModelScope)

    fun retry() {
        viewModelScope.launch { model.talk.refresh() }
    }

    fun refresh() = matches.refresh()

    fun person(handle: String) = people.profile(handle).map { (it as? Loaded.Ready)?.value }

    fun moveFailed(handle: String) = model.outbox.moveFailed(model.talk, talks.person(handle))

    fun end(chat: MatchChat, onDone: () -> Unit) = model.changing.run {
        matches.close(code)
        model.talk.show(chat.closed)
        onDone()
    }

    fun block(onLeave: () -> Unit) = model.leaving.run {
        matches.block(code)
        talks.forgetMatch(code)
        onLeave()
    }

    fun reveal(wants: Boolean, action: Action) = action.run { model.talk.show(matches.reveal(code, wants)) }

    suspend fun report(messageId: String?, reason: String, note: String) = matches.report(code, messageId, reason, note)

    @AssistedFactory
    interface Factory {
        fun create(code: String): MatchChatViewModel
    }
}
