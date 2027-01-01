package app.dreamer.messages

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.dreamer.ui.Corner
import app.dreamer.ui.Dim
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Moon
import app.dreamer.ui.Text
import app.dreamer.ui.Type

private val onPaper = Color(0xFF1D1A14)
private val cords by lazy(LazyThreadSafetyMode.NONE) {
    PathParser().parsePathString("M-16.6 4q8 -7 16.6 -3t16.6 -4M-9 14.6q3 -9 9 -13.6t7 -16").toPath()
}

@Composable
internal fun OnceCover(isSealed: Boolean, line: String, modifier: Modifier = Modifier) = Column(
    modifier = modifier
        .widthIn(max = 224.dp)
        .fillMaxWidth()
        .background(LocalPalette.current.raised, Corner)
        .padding(start = 12.dp, end = 12.dp, top = 24.dp, bottom = 18.dp),
    verticalArrangement = Arrangement.spacedBy(14.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    val warn = LocalPalette.current.warn
    Box(Modifier.size(72.dp)) {
        Moon(if (isSealed) 1f else 0.06f, Modifier.matchParentSize())
        if (isSealed) Canvas(Modifier.matchParentSize()) {
            withTransform({
                scale(size.width / 36, size.width / 36, Offset.Zero)
                translate(18f, 18f)
            }) {
                drawPath(cords, onPaper, style = Stroke(0.9f, cap = StrokeCap.Round))
                rotate(38f, Offset(0f, 1f)) {
                    drawRoundRect(warn, Offset(-3f, -2f), Size(6f, 6f), CornerRadius(0.8f))
                    drawRoundRect(onPaper, Offset(-3f, -2f), Size(6f, 6f), CornerRadius(0.8f), Stroke(0.5f))
                }
            }
        }
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(ONCE_NAME, style = Type.strong, align = TextAlign.Center)
        Dim(line, align = TextAlign.Center)
    }
}
