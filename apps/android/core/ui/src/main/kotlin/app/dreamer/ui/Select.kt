package app.dreamer.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupPositionProvider
import androidx.compose.ui.window.PopupProperties

private class Beside(private val gap: Int, private val isEnd: Boolean) : PopupPositionProvider {
    override fun calculatePosition(anchorBounds: IntRect, windowSize: IntSize, layoutDirection: LayoutDirection, popupContentSize: IntSize): IntOffset {
        val wanted = if (isEnd) anchorBounds.right - popupContentSize.width else anchorBounds.left
        val x = wanted.coerceIn(gap, (windowSize.width - popupContentSize.width - gap).coerceAtLeast(gap))
        val below = anchorBounds.bottom + gap
        val above = anchorBounds.top - gap - popupContentSize.height
        return IntOffset(x, if (below + popupContentSize.height > windowSize.height && above > 0) above else below)
    }
}

@Composable
fun Menu(isOpen: Boolean, onClose: () -> Unit, modifier: Modifier = Modifier, isEnd: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    val presence = remember { MutableTransitionState(false) }
    presence.targetState = isOpen
    if (!presence.currentState && !presence.targetState) return
    val palette = LocalPalette.current
    val gap = with(LocalDensity.current) { 6.dp.roundToPx() }
    val root = TransformOrigin(if (isEnd) 1f else 0f, 0f)
    Popup(remember(gap, isEnd) { Beside(gap, isEnd) }, onClose, PopupProperties(focusable = true)) {
        AnimatedVisibility(
            visibleState = presence,
            enter = fadeIn(tween(Beat.SHORT)) + scaleIn(tween(Beat.MEDIUM, easing = Swift), 0.92f, root) + slideInVertically(tween(Beat.MEDIUM, easing = Swift)) { -gap },
            exit = fadeOut(tween(Beat.QUICK)) + scaleOut(tween(Beat.QUICK), 0.96f, root),
        ) {
            Column(
                modifier = modifier
                    .shadow(12.dp, Corner)
                    .background(palette.panel, Corner)
                    .border(1.dp, palette.line, Corner)
                    .widthIn(min = 160.dp)
                    .heightIn(max = 320.dp)
                    .verticalScroll(rememberScrollState())
                    .padding(4.dp),
                content = content,
            )
        }
    }
}

@Composable
fun MenuItem(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    glyph: Glyph? = null,
    hint: String? = null,
    isSelected: Boolean = false,
    isWarning: Boolean = false,
) {
    val palette = LocalPalette.current
    val color = if (isWarning) palette.warn else if (isSelected) palette.accentBright else palette.dim
    CompositionLocalProvider(LocalContentColor provides color) {
        Row(
            modifier = modifier
                .ink(depth = 1f, onClick = onClick)
                .background(if (isSelected) palette.glow else palette.glow.copy(alpha = 0f), Corner)
                .heightIn(min = 44.dp)
                .padding(horizontal = 12.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (glyph != null) Icon(glyph)
            Column(Modifier.weight(1f, fill = false)) {
                Text(label)
                if (hint != null) Text(hint, style = Type.small, color = palette.faint)
            }
            if (isSelected) Icon(Glyph.Check)
        }
    }
}

@Composable
fun <T> Select(
    label: String?,
    value: T,
    options: List<Choice<T>>,
    modifier: Modifier = Modifier,
    name: String? = label,
    isEnabled: Boolean = true,
    onChange: (T) -> Unit,
) {
    var isOpen by remember { mutableStateOf(false) }
    var width by remember { mutableIntStateOf(0) }
    val turn = animateFloatAsState(if (isOpen) -1f else 1f, landing(), label = "select")
    val shown = options.firstOrNull { it.value == value }?.label.orEmpty()
    Column(modifier) {
        if (label != null) Dim(label, Modifier.padding(bottom = 4.dp))
        Box(Modifier.onSizeChanged { width = it.width }) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .underlined(isOpen)
                    .clip(Corner)
                    .clickable(isEnabled, role = Role.DropdownList) { isOpen = true }
                    .semantics { if (name != null) contentDescription = "$name，$shown" }
                    .heightIn(min = 44.dp)
                    .padding(vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                AnimatedContent(shown, Modifier.weight(1f), { fadeIn(tween(Beat.MEDIUM)) togetherWith fadeOut(tween(Beat.QUICK)) }, label = "select") {
                    Text(it, maxLines = 1)
                }
                Icon(Glyph.Down, Modifier.graphicsLayer { scaleY = turn.value }, color = LocalPalette.current.accent)
            }
            Menu(isOpen, { isOpen = false }, Modifier.widthIn(min = with(LocalDensity.current) { width.toDp() })) {
                for (option in options) MenuItem(
                    label = option.label,
                    onClick = {
                        isOpen = false
                        onChange(option.value)
                    },
                    modifier = Modifier.fillMaxWidth(),
                    hint = option.hint,
                    isSelected = option.value == value,
                )
            }
        }
    }
}
