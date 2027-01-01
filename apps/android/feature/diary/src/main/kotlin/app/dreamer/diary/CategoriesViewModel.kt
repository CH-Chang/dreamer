package app.dreamer.diary

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Action
import app.dreamer.data.CategoryFields
import app.dreamer.data.CategoryRepository
import app.dreamer.data.DreamRepository
import app.dreamer.data.Loaded
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

@HiltViewModel
internal class CategoriesViewModel @Inject constructor(
    private val repository: CategoryRepository,
    dreams: DreamRepository,
) : ViewModel() {
    val categories = repository.categories()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)

    val counts = dreams.all()
        .map { loaded -> (loaded as? Loaded.Ready)?.value?.flatMap { it.tags }?.groupingBy { it }?.eachCount() }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    val creation = Action(viewModelScope)
    val change = Action(viewModelScope)
    val deletion = Action(viewModelScope)

    fun create(fields: CategoryFields) = creation.run { repository.create(fields) }

    fun update(id: String, fields: CategoryFields, onDone: () -> Unit) = change.run {
        repository.update(id, fields)
        onDone()
    }

    fun delete(id: String, onDone: () -> Unit) = deletion.run {
        repository.delete(id)
        onDone()
    }

    fun retry() = repository.refresh()
}
