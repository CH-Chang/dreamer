package app.dreamer.dream

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Action
import app.dreamer.data.AiGuide
import app.dreamer.data.ArtworkRepository
import app.dreamer.data.ArtworkStudio
import app.dreamer.data.Category
import app.dreamer.data.CategoryRepository
import app.dreamer.data.Dream
import app.dreamer.data.DreamArt
import app.dreamer.data.DreamPatch
import app.dreamer.data.DreamRepository
import app.dreamer.data.Loaded
import app.dreamer.data.PreferenceStore
import app.dreamer.data.ServerAddress
import app.dreamer.data.TextAi
import app.dreamer.data.artOf
import app.dreamer.data.follow
import app.dreamer.data.noticeOf
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.filterIsInstance
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onStart
import kotlinx.coroutines.flow.stateIn

internal data class DreamPage(
    val dream: Dream,
    val art: DreamArt,
    val artNotice: String?,
    val categories: List<Category>,
)

private fun pageOf(dream: Loaded<Dream>, art: Loaded<DreamArt>, categories: List<Category>): Loaded<DreamPage> = when {
    dream is Loaded.Failed -> dream
    dream !is Loaded.Ready || art is Loaded.Waiting -> Loaded.Waiting
    art is Loaded.Ready -> Loaded.Ready(DreamPage(dream.value, art.value, null, categories))
    else -> Loaded.Ready(DreamPage(dream.value, DreamArt(), (art as Loaded.Failed).notice, categories))
}

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = DreamViewModel.Factory::class)
internal class DreamViewModel @AssistedInject constructor(
    @Assisted private val id: String,
    private val dreams: DreamRepository,
    private val artworks: ArtworkRepository,
    private val studio: ArtworkStudio,
    private val categories: CategoryRepository,
    private val ai: TextAi,
    private val guide: AiGuide,
    private val address: ServerAddress,
    preferences: PreferenceStore,
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(id: String): DreamViewModel
    }

    private val known = dreams.dream(id).stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)
    private val ready = known.filterIsInstance<Loaded.Ready<Dream>>().map { it.value }

    private val art: Flow<Loaded<DreamArt>> = combine(artworks.on(id), studio.generations) { loaded, generations ->
        when (loaded) {
            is Loaded.Ready -> Loaded.Ready(artOf(loaded.value, generations))
            is Loaded.Failed -> loaded
            Loaded.Waiting -> Loaded.Waiting
        }
    }

    private val loadedTags = ready
        .map { if (it.isMine) null else it.author?.handle }
        .distinctUntilChanged()
        .follow { categories.categories(it) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)

    val hasTags = loadedTags.map { it !is Loaded.Failed }

    private val tags = loadedTags
        .filterIsInstance<Loaded.Ready<List<Category>>>()
        .map { it.value }
        .onStart { emit(emptyList()) }

    val page = combine(known, art, tags, ::pageOf)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)

    val sameDay = ready
        .map { dream -> dream.takeIf(Dream::isMine)?.date }
        .distinctUntilChanged()
        .flatMapLatest { date -> if (date == null) emptyFlow() else othersOn(date) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val history = dreams.history(id).stateIn(viewModelScope, SharingStarted.WhileSubscribed(), Loaded.Waiting)

    val showsKeepsakes = preferences.preferences.map { it.showsKeepsakes }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)

    fun action() = Action(viewModelScope)

    fun link() = address.page("dream", id)

    fun retry() {
        dreams.refresh()
        artworks.refresh()
    }

    suspend fun save(patch: DreamPatch) {
        if (patch != DreamPatch()) dreams.update(id, patch)
    }

    suspend fun polish(text: TextFieldState) {
        if (guide.isNeeded()) return
        val source = text.text.toString()
        val polished = ai.polish(source)
        if (text.text.toString() != source) throw noticeOf("內文在潤飾時已變更，因此保留你的版本")
        text.setTextAndPlaceCursorAtEnd(polished)
    }

    suspend fun delete() = dreams.delete(id)

    private fun othersOn(date: String): Flow<List<Dream>> =
        dreams.month(YearMonth.from(LocalDate.parse(date)))
            .filterIsInstance<Loaded.Ready<List<Dream>>>()
            .map { month -> month.value.filter { it.date == date && it.id != id } }
}
