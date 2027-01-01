package app.dreamer.explore

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.focusTarget
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Dream
import app.dreamer.data.MediaKind
import app.dreamer.data.coverOf
import app.dreamer.engraving.LocalCalm
import app.dreamer.engraving.LocalScene
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.DreamPulse
import app.dreamer.ui.Empty
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalIsWide
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Place
import app.dreamer.ui.SheetFor
import app.dreamer.ui.Side
import app.dreamer.ui.Skeleton
import app.dreamer.ui.TagChips
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.onKeys
import app.dreamer.ui.topInset
import kotlinx.coroutines.launch

private const val LOAD_AHEAD = 3
private val steps = mapOf(Key.DirectionDown to 1, Key.PageDown to 1, Key.DirectionUp to -1, Key.PageUp to -1)

@Composable
fun FeedScreen(place: Place.Feed, comments: @Composable (String?, () -> Unit) -> Unit) {
    val viewModel = hiltViewModel<FeedViewModel, FeedViewModel.Factory> { it.create(place) }
    val feed by viewModel.feed.collectAsStateWithLifecycle()
    val navigator = LocalNavigator.current
    var reading by remember { mutableStateOf<Dream?>(null) }
    var commented by rememberSaveable { mutableStateOf<String?>(null) }
    val notice = feed.notice

    Box(Modifier.fillMaxSize().background(LocalPalette.current.ground)) {
        if (feed.slides.isEmpty()) {
            LaunchedEffect(feed.needsMore) { if (feed.needsMore) viewModel.loadMore() }
            when {
                notice != null -> LoadError(notice, viewModel::loadMore, Modifier.align(Alignment.Center))
                feed.isEnded -> Empty("這裡還沒有夢", Modifier.align(Alignment.Center)) {
                    Button("記下我的夢", { navigator.go(Place.Calendar) })
                }
                else -> FeedSkeleton()
            }
        } else {
            FeedPager(feed, place.dreamId, place.kind, viewModel, { reading = it }, { commented = it.id })
        }
        if (place.dreamId != null) IconButton(
            Glyph.Back, "離開", navigator::back,
            Modifier.padding(start = 10.dp, top = topInset() + 12.dp),
        )
    }
    SheetFor(reading, { reading = null }, { it.title.ifEmpty { "無標題" } }) { dream ->
        val categories by remember(dream.id) { viewModel.categories(dream.author?.handle) }.collectAsStateWithLifecycle(emptyList())
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text(dream.description, style = Type.tale)
            TagChips(dream.tags, categories)
        }
    }
    comments(commented) { commented = null }
}

@Composable
private fun BoxScope.FeedPager(
    feed: Feed,
    startId: String?,
    kind: MediaKind?,
    viewModel: FeedViewModel,
    onRead: (Dream) -> Unit,
    onComments: (Dream) -> Unit,
) {
    val slides = feed.slides
    val pager = rememberPagerState(slides.indexOfFirst { it.id == startId }.coerceAtLeast(0)) { slides.size }
    var isMuted by rememberSaveable { mutableStateOf(true) }
    val index = pager.settledPage.coerceAtMost(slides.lastIndex)

    LaunchedEffect(index, slides.size, feed.needsMore) {
        if (feed.needsMore && index >= slides.size - LOAD_AHEAD) viewModel.loadMore()
    }
    val scope = rememberCoroutineScope()
    val isCalm = LocalCalm.current
    val step by rememberUpdatedState { by: Int ->
        val next = pager.currentPage + by
        if (next in slides.indices) scope.launch {
            if (isCalm) pager.scrollToPage(next) else pager.animateScrollToPage(next)
        }
        Unit
    }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    val turning = Modifier
        .onKeys { event -> steps[event.key]?.let(step) != null }
        .focusRequester(focus)
        .focusTarget()
        .onWheel { step(it) }
    Glints(pager)
    VerticalPager(pager, turning.fillMaxSize(), beyondViewportPageCount = 1, key = { slides[it].id }) { page ->
        val offset = { pager.currentPage - page + pager.currentPageOffsetFraction }
        when (val slide = slides[page]) {
            is Slide.OfAd -> AdSlide(slide.ad, offset)
            is Slide.OfDream -> DreamSlide(
                dream = slide.dream,
                cover = slide.dream.coverOf(kind),
                address = viewModel.linkTo(slide.dream),
                offset = offset,
                isCurrent = page == index,
                isMuted = isMuted,
                onToggleSound = { isMuted = !isMuted },
                onRead = { onRead(slide.dream) },
                onComments = { onComments(slide.dream) },
            )
        }
    }
    if (LocalIsWide.current) Steps(index, slides.lastIndex, step)
    if (index == slides.lastIndex || feed.notice != null) Box(
        Modifier.align(Alignment.TopCenter).padding(start = 64.dp, end = 64.dp, top = topInset() + 20.dp),
    ) {
        when {
            feed.notice != null -> LoadError(feed.notice, viewModel::loadMore)
            feed.isLoading -> DreamPulse("載入更多")
            feed.isEnded -> Dim("今晚的夢到這裡")
        }
    }
}

@Composable
private fun Glints(pager: PagerState) {
    val scene = LocalScene.current
    val size = LocalWindowInfo.current.containerSize
    LaunchedEffect(pager.settledPage) {
        if (pager.settledPage > 0) scene.pulse(Offset(size.width / 2f, size.height * 0.78f), 1.1)
    }
}

@Composable
private fun BoxScope.Steps(index: Int, last: Int, onStep: (Int) -> Unit) =
    Column(Modifier.align(Alignment.BottomEnd).padding(28.dp), Arrangement.spacedBy(8.dp)) {
        IconButton(Glyph.Up, "上一個夢", { onStep(-1) }, isEnabled = index > 0)
        IconButton(Glyph.Down, "下一個夢", { onStep(1) }, isEnabled = index < last)
    }

@Composable
private fun FeedSkeleton() = Box(Modifier.fillMaxSize()) {
    Skeleton(Modifier.fillMaxSize())
    Box(Modifier.align(Alignment.Center).padding(Side)) { DreamPulse("載入中") }
}
