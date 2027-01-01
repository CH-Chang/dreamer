package app.dreamer.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val trip = 64.dp
private val moonSize = 22.dp

private class Refresh(
    private val scope: CoroutineScope,
    private val trip: Float,
    private val onSnap: () -> Unit,
    private val work: suspend () -> Unit,
) : NestedScrollConnection {
    val pull = Pull(scope)
    val isPulled by derivedStateOf { pull.offset > 0f }
    var isHeld = false
    var isBusy by mutableStateOf(false)
        private set

    override fun onPreScroll(available: Offset, source: NestedScrollSource) =
        if (isHeld && !isBusy && available.y < 0 && pull.offset > 0) Offset(0f, pull.by(available.y)) else Offset.Zero

    override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
        if (!isHeld || isBusy || available.y <= 0) return Offset.Zero
        val wasShort = pull.offset < trip
        pull.by(available.y * slackAt(pull.offset, trip * 2))
        if (wasShort && pull.offset >= trip) onSnap()
        return Offset(0f, available.y)
    }

    override suspend fun onPreFling(available: Velocity): Velocity {
        if (isBusy || pull.offset == 0f) return Velocity.Zero
        if (pull.offset < trip) pull.glide(0f) else start()
        return available
    }

    private fun start() {
        isBusy = true
        pull.glide(trip)
        scope.launch {
            try {
                coroutineScope {
                    launch { delay(Beat.SLOW.toLong()) }
                    work()
                }
            } finally {
                isBusy = false
                pull.glide(0f)
            }
        }
    }
}

@Composable
fun PullToRefresh(onRefresh: suspend () -> Unit, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val scope = rememberCoroutineScope()
    val feel = rememberFeel()
    val latest by rememberUpdatedState(onRefresh)
    val reach = with(LocalDensity.current) { trip.toPx() }
    val refresh = remember(reach, feel) { Refresh(scope, reach, { feel(Feel.Snap) }) { latest() } }
    Box(modifier.onGrip { refresh.isHeld = it }.nestedScroll(refresh)) {
        Box(Modifier.fillMaxSize().graphicsLayer { translationY = refresh.pull.offset }) { content() }
        if (refresh.isPulled) Waxing(refresh, reach)
    }
}

@Composable
private fun BoxScope.Waxing(refresh: Refresh, reach: Float) {
    val palette = LocalPalette.current
    val moon = remember { MoonDisc() }
    val top = topInset()
    val modifier = Modifier.align(Alignment.TopCenter).size(moonSize).graphicsLayer {
        val share = (refresh.pull.offset / reach).coerceIn(0f, 1f)
        translationY = top.toPx() + refresh.pull.offset * 0.7f - size.height
        alpha = share
        scaleX = 0.6f + 0.4f * share
        scaleY = scaleX
    }
    if (refresh.isBusy) Box(modifier, Alignment.Center) { Spinner(size = moonSize) }
    else Canvas(modifier) {
        val share = (refresh.pull.offset / reach).coerceIn(0f, 1f)
        with(moon) { drawMoon(center, size.minDimension / 2, share - 0.25f, palette.leaf, palette.ground) }
    }
}
