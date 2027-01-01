package app.dreamer.dream

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import app.dreamer.ui.Tide
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import coil3.size.Size
import java.io.File
import kotlinx.coroutines.launch

private const val STRIP_RATIO = 2.2f
private const val CLOSEST = 5f
private const val CLOSER = 2.5f

@Stable
internal class Zoom {
    var scale by mutableFloatStateOf(1f)
        private set
    var shift by mutableStateOf(Offset.Zero)
        private set

    fun change(center: Offset, pan: Offset, zoom: Float, size: IntSize) {
        val next = (scale * zoom).coerceIn(1f, CLOSEST)
        val from = center - Offset(size.width / 2f, size.height / 2f)
        place(next, (shift - from) * (next / scale) + from + pan, size)
    }

    fun place(scale: Float, shift: Offset, size: IntSize) {
        val x = size.width * (scale - 1) / 2
        val y = size.height * (scale - 1) / 2
        this.scale = scale
        this.shift = Offset(shift.x.coerceIn(-x, x), shift.y.coerceIn(-y, y))
    }

    suspend fun toggle(at: Offset, size: IntSize) {
        val (fromScale, fromShift) = scale to shift
        val target = if (scale > 1f) 1f else CLOSER
        val goal = if (target == 1f) Offset.Zero else (Offset(size.width / 2f, size.height / 2f) - at) * (target - 1)
        Animatable(0f).animateTo(1f, tween(400, easing = Tide)) {
            place(fromScale + (target - fromScale) * value, fromShift + (goal - fromShift) * value, size)
        }
    }

    fun reset() {
        scale = 1f
        shift = Offset.Zero
    }
}

private suspend fun PointerInputScope.followZoom(zoom: Zoom) = awaitEachGesture {
    awaitFirstDown(requireUnconsumed = false)
    do {
        val event = awaitPointerEvent()
        if (event.changes.size > 1 || zoom.scale > 1f) {
            val center = event.calculateCentroid()
            if (center != Offset.Unspecified) zoom.change(center, event.calculatePan(), event.calculateZoom(), size)
            event.changes.forEach { if (it.positionChanged()) it.consume() }
        }
    } while (event.changes.any { it.pressed })
}

@Composable
internal fun ZoomImage(file: File, label: String, isCurrent: Boolean, onFailed: () -> Unit, onZoom: (Boolean) -> Unit) {
    val zoom = remember(file) { Zoom() }
    val scope = rememberCoroutineScope()
    var isStrip by remember(file) { mutableStateOf(false) }
    val isZoomed by remember(zoom) { derivedStateOf { zoom.scale > 1f } }
    LaunchedEffect(isZoomed, isCurrent) {
        if (isCurrent) onZoom(isZoomed) else zoom.reset()
    }
    val frame = if (isStrip) {
        Modifier.verticalScroll(rememberScrollState()).widthIn(max = 640.dp).fillMaxWidth()
    } else {
        Modifier
            .fillMaxSize()
            .pointerInput(zoom) { detectTapGestures(onDoubleTap = { scope.launch { zoom.toggle(it, size) } }) }
            .pointerInput(zoom) { followZoom(zoom) }
            .graphicsLayer {
                scaleX = zoom.scale
                scaleY = zoom.scale
                translationX = zoom.shift.x
                translationY = zoom.shift.y
            }
    }
    val context = LocalContext.current
    val request = remember(file, isStrip) {
        ImageRequest.Builder(context).data(file).apply { if (!isStrip) size(Size.ORIGINAL) }.build()
    }
    AsyncImage(
        model = request,
        contentDescription = label,
        modifier = frame,
        onSuccess = { with(it.result.image) { isStrip = height > width * STRIP_RATIO } },
        onError = { onFailed() },
        contentScale = if (isStrip) ContentScale.FillWidth else ContentScale.Fit,
    )
}
