package app.dreamer.social

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.ScrollableState
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.gestures.scrollable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.layout.LazyLayout
import androidx.compose.foundation.lazy.layout.LazyLayoutItemProvider
import androidx.compose.foundation.lazy.layout.LazyLayoutMeasurePolicy
import androidx.compose.foundation.overscroll
import androidx.compose.foundation.rememberOverscrollEffect
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.semantics.ScrollAxisRange
import androidx.compose.ui.semantics.scrollBy as scrollByAction
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.verticalScrollAxisRange
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.dp
import app.dreamer.engraving.LocalCalm
import app.dreamer.ui.LocalDock
import app.dreamer.ui.LocalIsWide
import app.dreamer.ui.Side
import app.dreamer.ui.Skeleton
import app.dreamer.ui.Swift
import app.dreamer.ui.topInset
import kotlin.math.roundToInt
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch

private const val SKELETONS = 12
private const val GLIDE_MS = 420
private val loadAhead = 1200.dp

private class WallState(offset: Float) {
    var offset by mutableFloatStateOf(offset)
    var most by mutableIntStateOf(Int.MAX_VALUE)
    var shown = emptyMap<String, IntRect>()
    val risen = HashSet<String>()

    val scroll = ScrollableState { delta ->
        val former = this.offset
        this.offset = (former + delta).coerceIn(0f, most.toFloat())
        this.offset - former
    }

    companion object {
        val Saver = Saver<WallState, Float>({ it.offset }, ::WallState)
    }
}

private fun columnsFor(width: Float) = when {
    width >= 1600 -> 6
    width >= 1100 -> 5
    width >= 768 -> 4
    else -> 3
}

@Composable
@OptIn(ExperimentalFoundationApi::class)
fun TileWall(
    tiles: List<Tile>?,
    onOpen: (Tile) -> Unit,
    header: @Composable () -> Unit = {},
    footer: @Composable () -> Unit = {},
    onNearEnd: () -> Unit = {},
) {
    val state = rememberSaveable(saver = WallState.Saver) { WallState(0f) }
    val density = LocalDensity.current
    val isWide = LocalIsWide.current
    val isCalm = LocalCalm.current
    val columns = columnsFor(LocalWindowInfo.current.containerDpSize.width.value)
    val side = if (isWide) Side else 8.dp
    val gap = if (isWide) 8.dp else 4.dp
    val cells = remember(tiles, columns) { arrange(tiles?.map(Tile::artworkKind) ?: List(SKELETONS) { null }, columns) }
    val glide = remember(tiles) { Animatable(0f) }
    val former = remember(tiles) { state.shown }
    val latestNearEnd by rememberUpdatedState(onNearEnd)
    val rise = remember(state) { Rise(state.risen) }

    LaunchedEffect(tiles) { glide.animateTo(1f, tween(if (isCalm) 0 else GLIDE_MS, easing = Swift)) }
    LaunchedEffect(state, tiles) {
        val ahead = with(density) { loadAhead.toPx() }
        snapshotFlow { state.most < Int.MAX_VALUE && state.offset > state.most - ahead }
            .distinctUntilChanged()
            .filter { it }
            .collect { latestNearEnd() }
    }

    val provider = rememberUpdatedState(
        WallItems(tiles, header, footer) { tile -> TileView(tile, rise, onOpen) },
    )
    val measure = remember(cells, side, gap, density) {
        val (sidePx, gapPx) = with(density) { side.roundToPx() to gap.roundToPx() }
        var arrangement: Pair<Int, Arrangement>? = null
        LazyLayoutMeasurePolicy { constraints ->
            val width = constraints.maxWidth
            val height = constraints.maxHeight
            val wall = arrangement?.takeIf { it.first == width }?.second
                ?: Arrangement(cells, columns, width, sidePx, gapPx).also { arrangement = width to it }
            val free = Constraints.fixedWidth(width)
            val head = compose(0).map { it.measure(free) }
            val headHeight = head.maxOfOrNull(Placeable::height) ?: 0
            val wallEnd = headHeight + wall.height
            val foot = compose(cells.size + 1).map { it.measure(free) }
            val footHeight = foot.maxOfOrNull(Placeable::height) ?: 0
            state.most = (wallEnd + footHeight - height).coerceAtLeast(0)
            val top = state.offset.roundToInt().coerceAtMost(state.most)
            val seen = HashMap<String, IntRect>()
            val visible = wall.within(top - headHeight, top - headHeight + height).mapNotNull { index ->
                val rect = wall.rects[index]
                if (rect.bottom + headHeight < top) return@mapNotNull null
                tiles?.get(index)?.let { seen[it.id] = rect }
                Triple(index, rect, compose(index + 1).map { it.measure(Constraints.fixed(rect.width, rect.height)) })
            }
            state.shown = seen
            layout(width, height) {
                head.forEach { it.place(0, -top) }
                for ((index, rect, parts) in visible) {
                    val from = tiles?.get(index)?.let { former[it.id] } ?: rect
                    val y = headHeight + rect.top - top
                    if (from == rect) parts.forEach { it.place(rect.left, y) }
                    else parts.forEach {
                        it.placeWithLayer(rect.left, y) {
                            val rest = 1 - glide.value
                            transformOrigin = TransformOrigin(0f, 0f)
                            translationX = (from.left - rect.left) * rest
                            translationY = (from.top - rect.top) * rest
                            scaleX = 1 + (from.width.toFloat() / rect.width - 1) * rest
                            scaleY = 1 + (from.height.toFloat() / rect.height - 1) * rest
                        }
                    }
                }
                foot.forEach { it.place(0, wallEnd - top) }
            }
        }
    }
    val scope = rememberCoroutineScope()
    val overscroll = rememberOverscrollEffect()
    LazyLayout(
        itemProvider = { provider.value },
        modifier = Modifier
            .fillMaxSize()
            .clipToBounds()
            .overscroll(overscroll)
            .scrollable(state.scroll, Orientation.Vertical, overscroll, reverseDirection = true)
            .semantics {
                verticalScrollAxisRange = ScrollAxisRange({ state.offset }, { state.most.toFloat() })
                scrollByAction { _, y ->
                    scope.launch { state.scroll.scrollBy(y) }
                    true
                }
            },
        measurePolicy = measure,
    )
}

@OptIn(ExperimentalFoundationApi::class)
private class WallItems(
    private val tiles: List<Tile>?,
    private val header: @Composable () -> Unit,
    private val footer: @Composable () -> Unit,
    private val tile: @Composable (Tile) -> Unit,
) : LazyLayoutItemProvider {
    private val count = tiles?.size ?: SKELETONS
    override val itemCount = count + 2

    override fun getKey(index: Int): Any = when (index) {
        0 -> "head"
        count + 1 -> "foot"
        else -> tiles?.get(index - 1)?.id ?: index
    }

    override fun getContentType(index: Int): Any = when (index) {
        0 -> 0
        count + 1 -> 1
        else -> 2
    }

    @Composable
    override fun Item(index: Int, key: Any) = when (index) {
        0 -> Box(Modifier.padding(start = Side, end = Side, top = topInset() + 18.dp, bottom = 16.dp)) { header() }
        count + 1 -> Box(
            Modifier.fillMaxWidth().padding(start = Side, end = Side, bottom = LocalDock.current + 24.dp),
        ) { footer() }
        else -> if (tiles == null) Skeleton(Modifier.fillMaxSize()) else tile(tiles[index - 1])
    }
}
