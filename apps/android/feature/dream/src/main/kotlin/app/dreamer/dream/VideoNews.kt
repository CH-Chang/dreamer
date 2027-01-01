package app.dreamer.dream

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import app.dreamer.data.AccountRepository
import app.dreamer.data.Artwork
import app.dreamer.data.ArtworkKind
import app.dreamer.data.ArtworkRepository
import app.dreamer.data.ArtworkStudio
import app.dreamer.data.Generation
import app.dreamer.data.GenerationPhase
import app.dreamer.data.Loaded
import app.dreamer.ui.Button
import app.dreamer.ui.Corner
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.LocalDock
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Place
import app.dreamer.ui.Swift
import app.dreamer.ui.Text
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlin.time.Duration.Companion.minutes
import kotlin.time.TimeSource
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal data class News(val key: String, val dreamId: String, val text: String)

private val phaseNews = mapOf(
    GenerationPhase.Blocked to "影片需要你的授權才能繼續",
    GenerationPhase.Unsaved to "影片完成了，但還沒存好",
    GenerationPhase.Failed to "影片沒有完成",
)

internal fun newsOf(generations: Collection<Generation>, finished: Artwork?, seen: Set<String>): News? {
    val done = finished?.let { News("${it.id} done", it.dreamId, "影片完成了") }
    val others = generations.filter { it.artwork.kind == ArtworkKind.Video }.mapNotNull { (artwork, phase) ->
        phaseNews[phase]?.let { News("${artwork.id} $phase", artwork.dreamId, it) }
    }
    return (listOfNotNull(done) + others).firstOrNull { it.key !in seen }
}

private val resumePause = 1.minutes

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
internal class VideoNewsViewModel @Inject constructor(
    private val studio: ArtworkStudio,
    private val artworks: ArtworkRepository,
    account: AccountRepository,
) : ViewModel() {
    private val seen = MutableStateFlow(emptySet<String>())
    private var checkedAt = TimeSource.Monotonic.markNow()

    val news = combine(studio.generations, studio.finishedVideo, seen) { generations, finished, seen ->
        newsOf(generations.values, finished, seen)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    init {
        viewModelScope.launch {
            account.user.map { it?.id }.distinctUntilChanged()
                .flatMapLatest { if (it == null) emptyFlow() else artworks.mine() }
                .collect { mine -> (mine as? Loaded.Ready)?.value?.forEach(studio::resume) }
        }
    }

    fun dismiss(news: News) = seen.update { it + news.key }

    fun onReturn() {
        studio.wake()
        if (checkedAt.elapsedNow() < resumePause) return
        checkedAt = TimeSource.Monotonic.markNow()
        artworks.refresh()
    }
}

@Composable
fun VideoNews(place: Place? = null) {
    val viewModel = hiltViewModel<VideoNewsViewModel>()
    val navigator = LocalNavigator.current
    val palette = LocalPalette.current
    val news by viewModel.news.collectAsStateWithLifecycle()
    LifecycleResumeEffect(Unit) {
        viewModel.onReturn()
        onPauseOrDispose { }
    }
    LaunchedEffect(news, place) {
        news?.let { if (place == Place.Dream(it.dreamId)) viewModel.dismiss(it) }
    }
    Box(Modifier.fillMaxSize().padding(bottom = LocalDock.current + 8.dp), Alignment.BottomCenter) {
        AnimatedContent(
            targetState = news,
            transitionSpec = {
                (fadeIn(tween(350, easing = Swift)) + slideInVertically(tween(350, easing = Swift)) { it / 2 }) togetherWith
                    (fadeOut(tween(200)) + slideOutVertically(tween(200)) { it / 4 })
            },
            label = "news",
        ) { item ->
            if (item != null) Row(
                modifier = Modifier
                    .semantics { liveRegion = LiveRegionMode.Polite }
                    .background(palette.raised, Corner)
                    .border(1.dp, palette.line, Corner)
                    .padding(start = 20.dp, top = 4.dp, bottom = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(item.text, Modifier.weight(1f, fill = false))
                Button(
                    label = "去看看",
                    onClick = {
                        viewModel.dismiss(item)
                        navigator.go(Place.Dream(item.dreamId))
                    },
                    look = Look.Quiet,
                    isSmall = true,
                )
                IconButton(Glyph.Close, "關閉通知", { viewModel.dismiss(item) })
            }
        }
    }
}
