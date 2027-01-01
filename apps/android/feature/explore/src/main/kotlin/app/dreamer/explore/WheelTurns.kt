package app.dreamer.explore

import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.isCtrlPressed
import androidx.compose.ui.input.pointer.pointerInput
import kotlin.math.abs

private const val NOTCH = 64f
private const val PAUSE_MS = 140
private const val TURN_MS = 620
private const val START_DISTANCE = 10f
private const val NEW_SWIPE_DISTANCE = 40f
private const val NEW_SWIPE_RATIO = 3

internal class WheelTurns {
    private var lastAt = -TURN_MS.toLong()
    private var lastSize = 0f
    private var turnedAt = -TURN_MS.toLong()
    private var hasTurned = false
    private var distance = 0f

    fun turn(delta: Float, at: Long): Int {
        val size = abs(delta)
        val isFree = at - turnedAt >= TURN_MS
        val isNewSwipe = isFree && size >= NEW_SWIPE_DISTANCE && size > lastSize * NEW_SWIPE_RATIO
        if (at - lastAt > PAUSE_MS || isNewSwipe) {
            hasTurned = false
            distance = 0f
        }
        lastAt = at
        lastSize = size
        distance += delta
        if (hasTurned || !isFree || abs(distance) < START_DISTANCE) return 0
        hasTurned = true
        turnedAt = at
        return if (distance > 0) 1 else -1
    }
}

internal fun Modifier.onWheel(onTurn: (Int) -> Unit) = pointerInput(Unit) {
    val turns = WheelTurns()
    awaitPointerEventScope {
        while (true) {
            val event = awaitPointerEvent(PointerEventPass.Initial)
            if (event.type != PointerEventType.Scroll || event.keyboardModifiers.isCtrlPressed) continue
            val change = event.changes.first()
            val delta = change.scrollDelta
            if (abs(delta.x) > abs(delta.y)) continue
            change.consume()
            val step = turns.turn(delta.y * NOTCH, change.uptimeMillis)
            if (step != 0) onTurn(step)
        }
    }
}
