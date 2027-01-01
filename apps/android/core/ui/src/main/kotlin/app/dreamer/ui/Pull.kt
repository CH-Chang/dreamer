package app.dreamer.ui

import androidx.compose.animation.core.animate
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

private const val FALL_SHARE = 0.4f
private const val SLACK = 0.6f

internal fun fallsShut(offset: Float, height: Float, velocity: Float, fling: Float) =
    velocity > fling || offset > height * FALL_SHARE && velocity > -fling

internal fun slackAt(offset: Float, limit: Float) = SLACK * (1 - offset / limit).coerceIn(0f, 1f)

internal class Pull(private val scope: CoroutineScope) {
    var offset by mutableFloatStateOf(0f)
        private set
    private var gliding: Job? = null

    fun by(delta: Float): Float {
        gliding?.cancel()
        val former = offset
        offset = (former + delta).coerceAtLeast(0f)
        return offset - former
    }

    fun glide(target: Float, velocity: Float = 0f) {
        gliding?.cancel()
        if (offset == target) return
        gliding = scope.launch {
            animate(offset, target, velocity, landing(1f)) { value, _ -> offset = value.coerceAtLeast(0f) }
        }
    }
}

internal fun Modifier.onGrip(onChange: (Boolean) -> Unit) = pointerInput(Unit) {
    awaitEachGesture {
        awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
        onChange(true)
        try {
            do {
                val event = awaitPointerEvent(PointerEventPass.Initial)
            } while (event.changes.any { it.pressed })
        } finally {
            onChange(false)
        }
    }
}
