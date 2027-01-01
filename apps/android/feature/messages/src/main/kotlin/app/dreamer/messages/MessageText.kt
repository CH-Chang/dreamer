package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Loaded
import app.dreamer.data.Visibility
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.Icon
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Place
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.ink

@Composable
internal fun MessageText(text: String, files: AttachmentViewModel?, modifier: Modifier = Modifier) {
    val parts = remember(text, files) { files?.split(text) ?: listOf(TextPart(text)) }
    val styles = TextLinkStyles(SpanStyle(LocalPalette.current.accent, textDecoration = TextDecoration.Underline))
    val blocks = remember(parts, styles) { blocksOf(parts, styles) }
    Column(modifier) {
        for (block in blocks) {
            if (block.card == null) Text(block.text)
            else DreamCard(block.card, files!!)
        }
    }
}

private class Block(val text: AnnotatedString, val card: TextPart? = null)

private fun blocksOf(parts: List<TextPart>, styles: TextLinkStyles): List<Block> = buildList {
    var line = mutableListOf<TextPart>()
    fun close() {
        if (line.any { it.text.isNotBlank() }) add(Block(lineOf(line, styles)))
        line = mutableListOf()
    }
    for (part in parts) {
        if (part.dreamId == null) line += part else {
            close()
            add(Block(AnnotatedString(part.text), part))
        }
    }
    close()
}

private fun lineOf(parts: List<TextPart>, styles: TextLinkStyles) = buildAnnotatedString {
    for (part in parts) {
        if (part.href == null) append(part.text) else withLink(LinkAnnotation.Url(part.href, styles)) { append(part.text) }
    }
}

@Composable
private fun DreamCard(part: TextPart, files: AttachmentViewModel) {
    val navigator = LocalNavigator.current
    val palette = LocalPalette.current
    val id = part.dreamId ?: return
    val loaded by remember(id) { files.dream(id) }.collectAsStateWithLifecycle(Loaded.Waiting)
    val dream = (loaded as? Loaded.Ready)?.value?.takeIf { it.visibility == Visibility.Public }
    val open = Modifier.ink { navigator.go(Place.Dream(id)) }
    if (dream == null) {
        Text(part.text, open, color = palette.accent)
        return
    }
    Row(
        modifier = open
            .padding(vertical = 4.dp)
            .drawBehind { drawRect(palette.accent, size = Size(1.dp.toPx(), size.height)) }
            .padding(12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(Glyph.Night, size = 24.dp, color = palette.accent)
        Column {
            Text(dream.title.ifEmpty { "沒有標題的夢" }, style = Type.strong)
            Dim(dream.description, maxLines = 2)
            dream.author?.let { Text(it.name, style = Type.small, color = palette.accent) }
        }
    }
}
