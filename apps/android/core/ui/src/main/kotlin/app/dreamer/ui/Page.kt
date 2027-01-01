package app.dreamer.ui

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.coerceIn
import androidx.compose.ui.unit.dp
import app.dreamer.engraving.Picture
import app.dreamer.engraving.Plate

val LocalDock = compositionLocalOf { 0.dp }
val Side = 24.dp
private const val PLATE_SHARE = 0.42f
private val ROWS = 48.dp

@Composable
fun topInset() = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()

@Composable
private fun plateHeight(): Dp = minOf(LocalWindowInfo.current.containerDpSize.height * 0.4f, 360.dp)

@Composable
private fun Framed(picture: Picture?, content: @Composable (Modifier) -> Unit) {
    if (picture == null || !LocalIsWide.current) return content(Modifier.fillMaxSize())
    Row(Modifier.fillMaxSize()) {
        Plate(picture, Modifier.fillMaxWidth(PLATE_SHARE).fillMaxHeight(), isTall = true)
        content(Modifier.weight(1f).fillMaxHeight())
    }
}

@Composable
fun Page(
    picture: Picture? = null,
    spacing: Dp = 32.dp,
    scroll: ScrollState = rememberScrollState(),
    content: @Composable ColumnScope.() -> Unit,
) = Framed(picture) { frame ->
    val hasTop = picture != null && !LocalIsWide.current
    Column(frame.imePadding().verticalScroll(scroll)) {
        if (hasTop) Plate(picture, Modifier.fillMaxWidth().height(plateHeight()))
        Column(
            modifier = Modifier.fillMaxWidth().padding(
                start = Side,
                end = Side,
                top = if (hasTop) 24.dp else topInset() + 18.dp,
                bottom = LocalDock.current + 40.dp,
            ),
            verticalArrangement = Arrangement.spacedBy(spacing),
            content = content,
        )
    }
}

@Composable
fun LazyPage(
    picture: Picture? = null,
    spacing: Dp = 0.dp,
    state: LazyListState = rememberLazyListState(),
    onRefresh: (suspend () -> Unit)? = null,
    content: LazyListScope.() -> Unit,
) = Framed(picture) { frame ->
    val hasTop = picture != null && !LocalIsWide.current
    val list = @Composable { modifier: Modifier ->
        LazyColumn(
            modifier = modifier,
            state = state,
            contentPadding = PaddingValues(top = if (hasTop) 0.dp else topInset() + 18.dp, bottom = LocalDock.current + 40.dp),
            verticalArrangement = Arrangement.spacedBy(spacing),
        ) {
            if (hasTop) item("plate") { Plate(picture, Modifier.fillMaxWidth().height(plateHeight())) }
            content()
        }
    }
    if (onRefresh == null) list(frame.imePadding())
    else PullToRefresh(onRefresh, frame.imePadding()) { list(Modifier.fillMaxSize()) }
}

@Composable
fun PageHead(title: String, modifier: Modifier = Modifier, note: String? = null, onBack: (() -> Unit)? = null, back: String = "返回") =
    Column(modifier, Arrangement.spacedBy(4.dp)) {
        if (onBack != null) BackButton(onBack, back)
        Heading(title, style = Type.title)
        if (note != null) Dim(note)
    }

@Composable
fun Columns(left: @Composable ColumnScope.() -> Unit, right: @Composable ColumnScope.() -> Unit) {
    val between = (LocalWindowInfo.current.containerDpSize.width * 0.04f).coerceIn(40.dp, 80.dp)
    Layout({
        Column(verticalArrangement = Arrangement.spacedBy(ROWS), content = left)
        Column(verticalArrangement = Arrangement.spacedBy(ROWS), content = right)
    }) { measurables, constraints ->
        val half = (constraints.maxWidth - between.roundToPx()) / 2
        val isSplit = half >= 340.dp.roundToPx()
        val columns = measurables.map { it.measure(Constraints.fixedWidth(if (isSplit) half else constraints.maxWidth)) }
        val (first, second) = columns
        val drop = first.height + ROWS.roundToPx()
        layout(constraints.maxWidth, if (isSplit) maxOf(first.height, second.height) else drop + second.height) {
            first.placeRelative(0, 0)
            if (isSplit) second.placeRelative(constraints.maxWidth - half, 0) else second.placeRelative(0, drop)
        }
    }
}
