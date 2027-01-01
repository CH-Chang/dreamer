package app.dreamer.diary

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Category
import app.dreamer.data.CategoryRepository
import app.dreamer.data.Dream
import app.dreamer.data.DreamRepository
import app.dreamer.data.Loaded
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

internal data class Diary(val dreams: List<Dream>, val categories: List<Category>)

@HiltViewModel
internal class SearchViewModel @Inject constructor(
    private val dreams: DreamRepository,
    private val categories: CategoryRepository,
) : ViewModel() {
    val diary = combine(dreams.all(), categories.categories()) { dreams, categories ->
        when {
            dreams is Loaded.Failed -> dreams
            categories is Loaded.Failed -> categories
            dreams is Loaded.Ready && categories is Loaded.Ready -> Loaded.Ready(Diary(dreams.value, categories.value))
            else -> Loaded.Waiting
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)

    fun retry() {
        dreams.refresh()
        categories.refresh()
    }
}
