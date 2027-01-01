package app.dreamer.messages

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Action
import app.dreamer.data.Drive
import app.dreamer.data.GoogleAccess
import app.dreamer.data.Loaded
import app.dreamer.data.Message
import app.dreamer.data.MessageRepository
import app.dreamer.data.Talks
import app.dreamer.data.attempt
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.launch

@HiltViewModel(assistedFactory = ConversationViewModel.Factory::class)
internal class ConversationViewModel @AssistedInject constructor(
    private val messages: MessageRepository,
    private val talks: Talks,
    private val google: GoogleAccess,
    private val drive: Drive,
    private val spent: SpentPhotos,
    models: TalkModels,
    @Assisted private val handle: String,
) : ViewModel() {
    val model = models.create(talks.person(handle), viewModelScope, "對方接受後才能傳檔案")

    val accepting = Action(viewModelScope)
    val declining = Action(viewModelScope)

    fun retry() {
        viewModelScope.launch { model.talk.refresh() }
    }

    fun accept() = accepting.run { model.talk.show(messages.accept(handle)) }

    fun decline(onLeave: () -> Unit) = leave(declining, onLeave) { messages.decline(handle) }

    fun clear(onLeave: () -> Unit) = leave(model.leaving, onLeave) { messages.clear(handle) }

    fun afterBlock() = messages.refresh()

    fun unsend(message: Message, onNotice: (String) -> Unit, onDone: () -> Unit) = model.changing.run {
        val attachment = message.attachment
        val canDelete = attachment == null || attempt { google.authorize(GoogleAccess.DRIVE) } is Loaded.Ready
        messages.unsend(message.id)
        model.talk.messages.change { it.without(message.id) }
        onDone()
        when {
            attachment == null -> Unit
            attachment.once != null -> {
                if (!canDelete) onNotice("訊息已收回，下次授權 Google 時會刪除照片")
                spent.cleanNow()
            }
            !canDelete -> onNotice("訊息已收回，檔案還在你的雲端硬碟")
            else -> attempt { drive.delete(attachment.url) }
        }
    }

    private fun leave(action: Action, onLeave: () -> Unit, work: suspend () -> Unit) = action.run {
        work()
        talks.forget(handle)
        onLeave()
    }

    @AssistedFactory
    interface Factory {
        fun create(handle: String): ConversationViewModel
    }
}
