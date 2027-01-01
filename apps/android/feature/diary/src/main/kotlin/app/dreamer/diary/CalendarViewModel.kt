package app.dreamer.diary

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.AccountRepository
import app.dreamer.data.ArtworkKind
import app.dreamer.data.Category
import app.dreamer.data.CategoryRepository
import app.dreamer.data.Draft
import app.dreamer.data.DraftStore
import app.dreamer.data.Dream
import app.dreamer.data.DreamInput
import app.dreamer.data.DreamRepository
import app.dreamer.data.Loaded
import app.dreamer.data.TextAi
import app.dreamer.data.attempt
import app.dreamer.data.follow
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.LocalDate
import java.time.YearMonth
import javax.inject.Inject
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onStart
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal data class Days(val today: LocalDate, val month: YearMonth, val selected: LocalDate) {
    val canMoveOn get() = month < YearMonth.from(today)

    fun move(by: Long): Days {
        val next = month.plusMonths(by)
        return copy(month = next, selected = if (next == YearMonth.from(today)) today else next.atDay(1))
    }

    fun follow(now: LocalDate) = when {
        now == today -> this
        selected == today -> starting(now)
        else -> copy(today = now)
    }

    companion object {
        fun starting(today: LocalDate) = Days(today, YearMonth.from(today), today)
    }
}

internal class DayContent(val dreams: List<Dream>, val hasComic: Boolean, val hasVideo: Boolean)

internal data class MonthContent(val days: Map<LocalDate, DayContent> = emptyMap(), val count: Int = 0)

internal data class Sending(val isBusy: Boolean = false, val notice: String? = null)

@HiltViewModel
@OptIn(ExperimentalCoroutinesApi::class)
internal class CalendarViewModel @Inject constructor(
    account: AccountRepository,
    categories: CategoryRepository,
    private val dreams: DreamRepository,
    private val drafts: DraftStore,
    private val ai: TextAi,
) : ViewModel() {
    private val current = MutableStateFlow(Days.starting(LocalDate.now()))
    private val progress = MutableStateFlow(emptyMap<LocalDate, Sending>())
    private val user = account.user.stateIn(viewModelScope, SharingStarted.Eagerly, null)

    val days = current.asStateFlow()
    val sending = progress.asStateFlow()

    val content: StateFlow<Loaded<MonthContent>> = current.map { it.month }.distinctUntilChanged()
        .follow(dreams::month)
        .combine(dreams.drawn().onStart { emit(emptyMap()) }) { loaded, drawn ->
            when (loaded) {
                is Loaded.Ready -> Loaded.Ready(contentOf(loaded.value, drawn))
                is Loaded.Failed -> loaded
                Loaded.Waiting -> Loaded.Waiting
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)

    val categories: StateFlow<Loaded<List<Category>>> = categories.categories()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)

    fun select(date: LocalDate) = current.update { it.copy(selected = date) }

    fun move(by: Long) = current.update { it.move(by) }

    fun followToday() = current.update { it.follow(LocalDate.now()) }

    fun reload() = dreams.refresh()

    fun draft(date: LocalDate): Flow<Draft> = user.filterNotNull().flatMapLatest { user ->
        drafts.draft(user.id, date).map { it.copy(visibility = it.visibility ?: user.defaultVisibility) }
    }

    fun changeDraft(date: LocalDate, change: (Draft) -> Draft) {
        val user = user.value ?: return
        viewModelScope.launch(NonCancellable) { drafts.change(user.id, date, change) }
    }

    suspend fun save(date: LocalDate): Dream? = viewModelScope.async {
        val user = user.value ?: return@async null
        val draft = draft(date).first()
        val text = draft.description.trim()
        if (text.isEmpty() || progress.value[date]?.isBusy == true) return@async null
        progress.update { it + (date to Sending(isBusy = true)) }
        val result = attempt {
            val titles = ai.titlesQuietly(text)
            val visibility = draft.visibility ?: user.defaultVisibility
            dreams.create(DreamInput("$date", text, draft.kind, draft.tags, visibility, titles))
        }
        progress.update { it + (date to Sending(notice = (result as? Loaded.Failed)?.notice)) }
        if (result is Loaded.Ready) drafts.drop(user.id, date)
        (result as? Loaded.Ready)?.value
    }.await()
}

private fun contentOf(dreams: List<Dream>, drawn: Map<String, Set<ArtworkKind>>) = MonthContent(
    days = dreams.groupBy { LocalDate.parse(it.date) }.mapValues { (_, dreams) ->
        DayContent(
            dreams = dreams,
            hasComic = dreams.any { ArtworkKind.Comic in drawn[it.id].orEmpty() },
            hasVideo = dreams.any { ArtworkKind.Video in drawn[it.id].orEmpty() },
        )
    },
    count = dreams.size,
)
