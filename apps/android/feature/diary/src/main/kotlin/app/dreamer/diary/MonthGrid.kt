package app.dreamer.diary

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseInOut
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.dreamer.engraving.LocalCalm
import app.dreamer.engraving.phaseOf
import app.dreamer.ui.Beat
import app.dreamer.ui.Dim
import app.dreamer.ui.Feel
import app.dreamer.ui.InkTouch
import app.dreamer.ui.LocalIsWide
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.PhaseMoon
import app.dreamer.ui.Rule
import app.dreamer.ui.Side
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.landing
import app.dreamer.ui.onKeys
import app.dreamer.ui.popping
import app.dreamer.ui.rememberFeel
import java.time.LocalDate
import java.time.YearMonth
import kotlin.math.abs
import kotlinx.coroutines.launch

private val weekdays = listOf("日", "一", "二", "三", "四", "五", "六")
private val steps = mapOf(Key.DirectionLeft to -1, Key.DirectionRight to 1, Key.DirectionUp to -7, Key.DirectionDown to 7)
private val swipeDistance = 48.dp
private const val ENTRY = 0.25f
private const val FOLLOW = 0.5f
private const val STIFF = 0.12f
private val flame by lazy(LazyThreadSafetyMode.NONE) {
    PathParser().parsePathString("M5 14C1 11.5 2.5 7 5.5 0C7 6 10 11 5 14Z").toPath()
}

internal fun slideFor(share: Float, canMoveOn: Boolean) = share * if (share < 0 && !canMoveOn) STIFF else FOLLOW

@Composable
internal fun MonthGrid(
    days: Days,
    content: Map<LocalDate, DayContent>,
    isLoading: Boolean,
    places: MutableMap<LocalDate, Offset>,
    onSelect: (LocalDate) -> Unit,
    onMove: (Long) -> Unit,
) {
    val canMoveOn by rememberUpdatedState(days.canMoveOn)
    val move by rememberUpdatedState(onMove)
    val cells = remember(days.month) { List(days.month.lengthOfMonth()) { FocusRequester() } }
    val keys = remember { GridKeys() }
    LaunchedEffect(days.month) {
        if (!keys.hasMoved) return@LaunchedEffect
        keys.hasMoved = false
        if (YearMonth.from(days.selected) == days.month) cells[days.selected.dayOfMonth - 1].requestFocus()
    }
    fun press(key: Key): Boolean {
        val step = steps[key]
        when {
            step != null -> {
                val day = keys.day + step
                if (day !in 1..cells.size) return true
                val date = days.month.atDay(day)
                if (date <= days.today || date in content) cells[day - 1].requestFocus()
            }
            key == Key.PageUp || key == Key.PageDown && days.canMoveOn -> {
                keys.hasMoved = true
                onMove(if (key == Key.PageUp) -1 else 1)
            }
            else -> return false
        }
        return true
    }
    val isCalm = LocalCalm.current
    val feel = rememberFeel()
    val scope = rememberCoroutineScope()
    val former = remember { MonthTrail(days.month) }
    val slide = remember(days.month) { Animatable(if (isCalm) 0f else former.sideOf(days.month)) }
    val current by rememberUpdatedState(slide)
    LaunchedEffect(slide) { slide.animateTo(0f, landing()) }
    val spread = if (LocalIsWide.current) 0.dp else Side - 4.dp
    Column(
        Modifier.spreading(spread).pointerInput(isCalm) {
            var across = 0f
            fun settle() = scope.launch { current.animateTo(0f, landing()) }
            detectHorizontalDragGestures(
                onDragStart = { across = 0f },
                onDragCancel = { settle() },
                onDragEnd = {
                    val isFar = abs(across) >= swipeDistance.toPx()
                    if (isFar && (across > 0 || canMoveOn)) {
                        feel(Feel.Snap)
                        move(if (across > 0) -1 else 1)
                    } else settle()
                },
            ) { _, amount ->
                across += amount
                if (!isCalm) scope.launch { current.snapTo(slideFor(across / size.width, canMoveOn)) }
            }
        },
    ) {
        Row(Modifier.fillMaxWidth().padding(bottom = 8.dp)) {
            for (weekday in weekdays) Dim(weekday, Modifier.weight(1f), TextAlign.Center)
        }
        Rule(Modifier.padding(horizontal = spread))
        val first = days.month.atDay(1).dayOfWeek.value % 7
        val count = days.month.lengthOfMonth()
        val sliding = Modifier.graphicsLayer {
            translationX = size.width * slide.value
            alpha = (1 - abs(slide.value) * 2).coerceIn(0f, 1f) * if (isLoading) 0.6f else 1f
        }
        Column(sliding.onKeys { press(it.key) }) {
            for (week in 0..(first + count - 1) / 7) Row(Modifier.fillMaxWidth()) {
                for (column in 0..6) {
                    val day = week * 7 + column - first + 1
                    if (day !in 1..count) {
                        Spacer(Modifier.weight(1f))
                        continue
                    }
                    val date = days.month.atDay(day)
                    DayCell(
                        date = date,
                        content = content[date],
                        today = days.today,
                        isSelected = date == days.selected,
                        modifier = Modifier
                            .weight(1f)
                            .onGloballyPositioned { places[date] = it.boundsInWindow().center }
                            .focusRequester(cells[day - 1])
                            .onFocusChanged { if (it.isFocused) keys.day = day },
                        onSelect = { onSelect(date) },
                    )
                }
            }
        }
    }
}

private class MonthTrail(private var last: YearMonth) {
    fun sideOf(month: YearMonth): Float {
        val side = month.compareTo(last).coerceIn(-1, 1) * ENTRY
        last = month
        return side
    }
}

private class GridKeys {
    var day = 1
    var hasMoved = false
}

private fun Modifier.spreading(by: Dp) = layout { measurable, constraints ->
    val extra = by.roundToPx()
    val placeable = measurable.measure(constraints.copy(minWidth = 0, maxWidth = constraints.maxWidth + extra * 2))
    layout(constraints.maxWidth, placeable.height) { placeable.place(-extra, 0) }
}

private fun labelOf(date: LocalDate, isToday: Boolean, content: DayContent?) = listOfNotNull(
    "${date.monthValue}月${date.dayOfMonth}日",
    "今天".takeIf { isToday },
    content?.let { "${it.dreams.size} 個夢境" },
    "有漫畫".takeIf { content?.hasComic == true },
    "有影片".takeIf { content?.hasVideo == true },
).joinToString(" ")

private val dayTouch = InkTouch(isRound = true)

@Composable
private fun DayCell(
    date: LocalDate,
    content: DayContent?,
    today: LocalDate,
    isSelected: Boolean,
    modifier: Modifier,
    onSelect: () -> Unit,
) {
    val palette = LocalPalette.current
    val source = remember { MutableInteractionSource() }
    val isPressed by source.collectIsPressedAsState()
    val isFocused by source.collectIsFocusedAsState()
    val isEnabled = date <= today || content != null
    val ring = animateFloatAsState(if (isSelected) 1f else if (isPressed || isFocused) 0.6f else 0f, tween(Beat.SHORT), label = "ring")
    val reach = animateFloatAsState(if (isSelected) 1f else if (isPressed) 0.94f else 0.86f, landing(), label = "reach")
    val dip = animateFloatAsState(if (isPressed) 0.84f else 1f, popping(), label = "dip")
    val color = if (isSelected) palette.accent else if (content != null) palette.fore else palette.dim
    Box(
        modifier = modifier
            .height(64.dp)
            .alpha(if (isEnabled) 1f else 0.5f)
            .clickable(source, dayTouch, isEnabled, role = Role.Button, onClick = onSelect)
            .drawBehind {
                val size = Size(minOf(size.width, 48.dp.toPx()), size.height - 6.dp.toPx()) * reach.value
                drawRoundRect(
                    color = palette.accent,
                    topLeft = Offset((this.size.width - size.width) / 2, (this.size.height - size.height) / 2),
                    size = size,
                    cornerRadius = CornerRadius(4.dp.toPx()),
                    alpha = ring.value.coerceIn(0f, 1f),
                    style = Stroke(1.dp.toPx()),
                )
            }
            .clearAndSetSemantics {
                contentDescription = labelOf(date, date == today, content)
                role = Role.Button
                selected = isSelected
                if (isEnabled) onClick { onSelect(); true } else disabled()
            },
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
            val dipping = Modifier.size(24.dp).graphicsLayer {
                scaleX = dip.value
                scaleY = dip.value
            }
            if (content != null) PhaseMoon(remember(date) { phaseOf(date) }, dipping, sparks = content.dreams.size - 1)
            else Canvas(dipping) { drawCircle(palette.edge, 1.2.dp.toPx()) }
            Row(horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("${date.dayOfMonth}", style = Type.small, color = color)
                if (content?.hasComic == true) Box(Modifier.size(4.dp).rotate(45f).background(palette.accent))
                if (content?.hasVideo == true) Box(Modifier.size(4.dp).background(palette.accent, CircleShape))
            }
        }
        if (date == today) Flame()
    }
}

@Composable
private fun BoxScope.Flame() {
    val palette = LocalPalette.current
    val age = if (LocalCalm.current) null else rememberInfiniteTransition(label = "flame")
        .animateFloat(0f, 1f, infiniteRepeatable(tween(1900, easing = EaseInOut), RepeatMode.Reverse), label = "flicker")
    Canvas(
        Modifier.align(Alignment.TopCenter).offset(y = (-3).dp).size(9.dp, 12.dp).graphicsLayer {
            val sway = age?.value ?: 0f
            transformOrigin = TransformOrigin(0.5f, 1f)
            scaleX = 1 - 0.06f * sway
            scaleY = 1 + 0.08f * sway
        },
    ) {
        scale(size.height / 14, Offset.Zero) {
            drawPath(flame, palette.leaf)
            drawPath(flame, palette.accent, style = Stroke(0.8f))
        }
    }
}
