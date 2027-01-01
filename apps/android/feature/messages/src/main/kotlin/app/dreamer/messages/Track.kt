package app.dreamer.messages

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.unit.dp
import app.dreamer.ui.LocalPalette

@Composable
internal fun Track(
    label: String,
    share: () -> Float,
    modifier: Modifier = Modifier,
    isEnabled: Boolean = true,
    onSeek: (Float) -> Unit,
) {
    val palette = LocalPalette.current
    val seek by rememberUpdatedState(onSeek)
    val touch = if (isEnabled) {
        Modifier
            .pointerInput(Unit) { detectTapGestures { seek((it.x / size.width).coerceIn(0f, 1f)) } }
            .pointerInput(Unit) {
                detectHorizontalDragGestures { change, _ -> seek((change.position.x / size.width).coerceIn(0f, 1f)) }
            }
    } else Modifier
    Canvas(
        modifier.fillMaxWidth().height(44.dp).then(touch).semantics {
            contentDescription = label
            progressBarRangeInfo = ProgressBarRangeInfo(share().coerceIn(0f, 1f), 0f..1f)
            if (isEnabled) setProgress { seek(it.coerceIn(0f, 1f)); true }
        },
    ) {
        val middle = size.height / 2
        val at = size.width * share().coerceIn(0f, 1f)
        drawLine(palette.edge, Offset(0f, middle), Offset(size.width, middle), 1.dp.toPx())
        drawLine(palette.accent, Offset(0f, middle), Offset(at, middle), 2.dp.toPx())
        drawCircle(palette.accent, 6.dp.toPx(), Offset(at, middle))
    }
}
