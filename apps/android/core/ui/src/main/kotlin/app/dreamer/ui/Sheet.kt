package app.dreamer.ui

import androidx.activity.compose.PredictiveBackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.rememberTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import app.dreamer.engraving.LocalCalm
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val LEAN = 0.08f
private val fling = 700.dp
private val spare = 64.dp

@Composable
private fun Modifier.falling(pull: Pull, scroll: ScrollState, onFall: () -> Unit, height: () -> Int): Modifier {
    val feel = rememberFeel()
    val fall by rememberUpdatedState(onFall)
    val speed = with(LocalDensity.current) { fling.toPx() }
    var isHeld by remember { mutableStateOf(false) }
    fun move(delta: Float): Float {
        val wasShut = fallsShut(pull.offset, height().toFloat(), 0f, speed)
        return pull.by(delta).also {
            if (fallsShut(pull.offset, height().toFloat(), 0f, speed) != wasShut) feel(Feel.Snap)
        }
    }
    fun release(velocity: Float) {
        if (!fallsShut(pull.offset, height().toFloat(), velocity, speed)) return pull.glide(0f, velocity)
        pull.glide(height().toFloat(), velocity)
        fall()
    }
    val nested = remember(pull, speed) {
        object : NestedScrollConnection {
            override fun onPreScroll(available: Offset, source: NestedScrollSource) =
                if (isHeld && available.y < 0 && pull.offset > 0) Offset(0f, move(available.y)) else Offset.Zero

            override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource) =
                if (isHeld && available.y > 0 && scroll.value == 0) Offset(0f, move(available.y)) else Offset.Zero

            override suspend fun onPreFling(available: Velocity): Velocity {
                if (pull.offset == 0f) return Velocity.Zero
                release(available.y)
                return available
            }
        }
    }
    return onGrip { isHeld = it }
        .nestedScroll(nested)
        .draggable(rememberDraggableState { move(it) }, Orientation.Vertical, onDragStopped = { release(it) })
}

@Composable
fun Sheet(
    isOpen: Boolean,
    onClose: () -> Unit,
    title: String,
    isAlert: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    val presence = remember { MutableTransitionState(false) }
    presence.targetState = isOpen
    if (!presence.currentState && !presence.targetState) return
    val transition = rememberTransition(presence, "sheet")
    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        val window = (LocalView.current.parent as? DialogWindowProvider)?.window
        SideEffect {
            window?.setDimAmount(0f)
            window?.setWindowAnimations(0)
        }
        val palette = LocalPalette.current
        val isWide = LocalIsWide.current
        val isCalm = LocalCalm.current
        val scope = rememberCoroutineScope()
        val pull = remember { Pull(scope) }
        val scroll = rememberScrollState()
        var height by remember { mutableIntStateOf(0) }
        var lean by remember { mutableFloatStateOf(0f) }
        val stillOpen by rememberUpdatedState(isOpen)
        val fall: () -> Unit = {
            onClose()
            scope.launch {
                delay(Beat.SLOW.toLong())
                if (stillOpen) pull.glide(0f)
            }
        }
        LaunchedEffect(isOpen) { if (isOpen) pull.glide(0f) }
        PredictiveBackHandler(isOpen) { events ->
            try {
                events.collect { lean = it.progress }
                onClose()
            } finally {
                scope.launch { animate(lean, 0f, animationSpec = landing()) { value, _ -> lean = value } }
            }
        }
        Box(Modifier.fillMaxSize(), if (isWide) Alignment.Center else Alignment.BottomCenter) {
            transition.AnimatedVisibility({ it }, enter = fadeIn(tween(Beat.MEDIUM)), exit = fadeOut(tween(Beat.SHORT))) {
                Box(
                    Modifier
                        .fillMaxSize()
                        .graphicsLayer { alpha = if (height == 0) 1f else 1 - (pull.offset / height).coerceIn(0f, 1f) }
                        .background(palette.scrim)
                        .pointerInput(Unit) { detectTapGestures { onClose() } },
                )
            }
            transition.AnimatedVisibility(
                visible = { it },
                enter = when {
                    isCalm -> fadeIn(tween(Beat.SHORT))
                    isWide -> fadeIn(tween(Beat.SHORT)) + scaleIn(soft(), 0.9f)
                    else -> slideInVertically(softSlide) { it }
                },
                exit = if (isCalm || isWide) fadeOut(tween(Beat.SHORT)) else slideOutVertically(tween(Beat.SHORT)) { it },
            ) {
                Column(
                    Modifier
                        .statusBarsPadding()
                        .then(if (isWide) Modifier.padding(24.dp) else Modifier.padding(top = 40.dp).falling(pull, scroll, fall) { height })
                        .leaning({ lean }, { pull.offset }, isWide)
                        .then(if (isWide) Modifier.widthIn(max = 512.dp).border(1.dp, palette.line, Corner) else Modifier)
                        .fillMaxWidth()
                        .background(palette.panel)
                        .onSizeChanged { height = it.height }
                        .drawBehind {
                            drawRect(palette.accent, size = Size(size.width, 1.dp.toPx()))
                            if (isWide) return@drawBehind
                            drawRect(palette.panel, Offset(0f, size.height), Size(size.width, spare.toPx()))
                            val grip = Size(32.dp.toPx(), 3.dp.toPx())
                            drawRoundRect(palette.edge, Offset((size.width - grip.width) / 2, 9.dp.toPx()), grip, CornerRadius(grip.height))
                        }
                        .pointerInput(Unit) { detectTapGestures { } }
                        .semantics { paneTitle = title }
                        .imePadding()
                        .navigationBarsPadding(),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        Heading(title, Modifier.weight(1f).padding(vertical = 8.dp))
                        if (!isAlert) IconButton(Glyph.Close, "關閉", onClose, Modifier.offset(x = 8.dp))
                    }
                    Column(
                        modifier = Modifier
                            .weight(1f, fill = false)
                            .verticalScroll(scroll)
                            .padding(start = 24.dp, end = 24.dp, bottom = 20.dp),
                        content = content,
                    )
                }
            }
        }
    }
}

private fun Modifier.leaning(lean: () -> Float, drop: () -> Float, isWide: Boolean) = graphicsLayer {
    val by = lean()
    transformOrigin = TransformOrigin(0.5f, if (isWide) 0.5f else 1f)
    scaleX = 1 - LEAN * by
    scaleY = scaleX
    translationY = drop() + if (isWide) 0f else 32.dp.toPx() * by
}

@Composable
fun <T : Any> SheetFor(
    value: T?,
    onClose: () -> Unit,
    title: (T) -> String,
    isAlert: Boolean = false,
    content: @Composable ColumnScope.(T) -> Unit,
) {
    var last by remember { mutableStateOf(value) }
    if (value != null) last = value
    last?.let { shown -> Sheet(value != null, onClose, title(shown), isAlert) { content(shown) } }
}

@Composable
fun MessageBox(
    isOpen: Boolean,
    title: String,
    message: String,
    onConfirm: () -> Unit,
    onCancel: () -> Unit,
    confirm: String = "確定",
    cancel: String = "取消",
    isBusy: Boolean = false,
    error: String? = null,
) = Sheet(isOpen, onCancel, title, isAlert = true) {
    Text(message, color = LocalPalette.current.dim)
    ErrorText(error)
    Actions(Modifier.padding(top = 24.dp)) {
        Button(cancel, onCancel, look = Look.Quiet)
        Button(confirm, onConfirm, look = Look.Danger, isBusy = isBusy, hasFailed = error != null)
    }
}
