package app.dreamer.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.rememberTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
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
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider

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
        Box(Modifier.fillMaxSize(), if (isWide) Alignment.Center else Alignment.BottomCenter) {
            transition.AnimatedVisibility({ it }, enter = fadeIn(tween(200)), exit = fadeOut(tween(200))) {
                Box(Modifier.fillMaxSize().background(palette.scrim).pointerInput(Unit) { detectTapGestures { onClose() } })
            }
            transition.AnimatedVisibility(
                visible = { it },
                enter = fadeIn(tween(400, easing = Tide)) + slideInVertically(tween(400, easing = Tide)) { it / 6 },
                exit = fadeOut(tween(160)) + slideOutVertically(tween(160)) { it / 10 },
            ) {
                val frame = if (isWide) Modifier.padding(24.dp).widthIn(max = 512.dp).border(1.dp, palette.line, Corner) else Modifier
                Column(
                    frame
                        .statusBarsPadding()
                        .padding(top = if (isWide) 0.dp else 40.dp)
                        .fillMaxWidth()
                        .background(palette.panel)
                        .drawBehind { drawRect(palette.accent, size = Size(size.width, 1.dp.toPx())) }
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
                            .verticalScroll(rememberScrollState())
                            .padding(start = 24.dp, end = 24.dp, bottom = 20.dp),
                        content = content,
                    )
                }
            }
        }
    }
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
