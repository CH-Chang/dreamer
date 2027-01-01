package app.dreamer.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorProducer
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.takeOrElse
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

private const val BOX = 24f

internal fun engravedLine(width: Float) = Stroke(width, cap = StrokeCap.Round, join = StrokeJoin.Round)

internal fun DrawScope.engraved(path: Path, box: Float, width: Float, color: Color) =
    scale(size.minDimension / box, Offset.Zero) { drawPath(path, color, style = engravedLine(width)) }

@Composable
fun Icon(glyph: Glyph, modifier: Modifier = Modifier, size: Dp = 20.dp, color: Color = Color.Unspecified) {
    val shown = color.takeOrElse { LocalContentColor.current }
    Canvas(modifier.size(size)) { engraved(glyph.path, BOX, 1.5f, shown) }
}

@Composable
fun Icon(glyph: Glyph, color: ColorProducer, modifier: Modifier = Modifier, size: Dp = 20.dp) =
    Canvas(modifier.size(size)) { engraved(glyph.path, BOX, 1.5f, color.invoke()) }
