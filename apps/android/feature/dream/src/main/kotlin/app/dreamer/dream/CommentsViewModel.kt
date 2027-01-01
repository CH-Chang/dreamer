package app.dreamer.dream

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Action
import app.dreamer.data.Comment
import app.dreamer.data.CommentRepository
import app.dreamer.data.DreamRepository
import app.dreamer.data.Loaded
import app.dreamer.data.removedWith
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.stateIn

@HiltViewModel(assistedFactory = CommentsViewModel.Factory::class)
internal class CommentsViewModel @AssistedInject constructor(
    @Assisted private val dreamId: String,
    private val comments: CommentRepository,
    private val dreams: DreamRepository,
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(dreamId: String): CommentsViewModel
    }

    val list = comments.on(dreamId).stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)

    val dream by lazy { dreams.dream(dreamId).stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting) }

    fun action() = Action(viewModelScope)

    fun retry() = comments.refresh()

    fun retryDream() = dreams.refresh()

    suspend fun write(content: String, parentId: String?): Comment = comments.write(dreamId, content, parentId)

    suspend fun delete(id: String) {
        val known = (list.value as? Loaded.Ready)?.value.orEmpty()
        comments.delete(dreamId, id, known.removedWith(id))
    }

    fun unsent(place: String) = comments.unsent(place)

    fun keep(place: String, text: String) = comments.keep(place, text)
}
