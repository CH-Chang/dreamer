package app.dreamer.ui

import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorProducer
import androidx.compose.ui.graphics.takeOrElse
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow

val LocalContentColor = compositionLocalOf { Color.Unspecified }

@Composable
fun Text(
    text: String,
    modifier: Modifier = Modifier,
    style: TextStyle = Type.body,
    color: Color = Color.Unspecified,
    align: TextAlign = TextAlign.Unspecified,
    maxLines: Int = Int.MAX_VALUE,
) {
    val shown = color.takeOrElse { LocalContentColor.current }
    BasicText(text, modifier, style.merge(textAlign = align), maxLines = maxLines, overflow = TextOverflow.Ellipsis, color = { shown })
}

@Composable
fun Text(
    text: AnnotatedString,
    modifier: Modifier = Modifier,
    style: TextStyle = Type.body,
    color: Color = Color.Unspecified,
    align: TextAlign = TextAlign.Unspecified,
    maxLines: Int = Int.MAX_VALUE,
) {
    val shown = color.takeOrElse { LocalContentColor.current }
    BasicText(text, modifier, style.merge(textAlign = align), maxLines = maxLines, overflow = TextOverflow.Ellipsis, color = { shown })
}

@Composable
fun Text(
    text: String,
    color: ColorProducer,
    modifier: Modifier = Modifier,
    style: TextStyle = Type.body,
    align: TextAlign = TextAlign.Unspecified,
    maxLines: Int = Int.MAX_VALUE,
) = BasicText(text, modifier, style.merge(textAlign = align), maxLines = maxLines, overflow = TextOverflow.Ellipsis, color = color)

@Composable
fun Dim(text: String, modifier: Modifier = Modifier, align: TextAlign = TextAlign.Unspecified, maxLines: Int = Int.MAX_VALUE) =
    Text(text, modifier, Type.small, LocalPalette.current.dim, align, maxLines)

@Composable
fun Heading(text: String, modifier: Modifier = Modifier, style: TextStyle = Type.head) =
    Text(text, modifier.semantics { heading() }, style)
