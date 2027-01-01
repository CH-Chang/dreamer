package app.dreamer.dream

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import app.dreamer.data.Comment
import app.dreamer.ui.Avatar
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Place
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.arriving
import app.dreamer.ui.ink
import app.dreamer.ui.localDate

@Composable
internal fun CommentItem(
    comment: Comment,
    isNew: Boolean,
    onReply: (() -> Unit)?,
    onDelete: (() -> Unit)?,
    onMore: (() -> Unit)?,
) {
    val palette = LocalPalette.current
    val navigator = LocalNavigator.current
    val author = comment.author
        ?: return Text("這則留言已刪除", Modifier.padding(vertical = 8.dp), color = palette.dim)
    Column(Modifier.arriving(TransformOrigin(0f, 1f)) { isNew }) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Row(Modifier.weight(1f)) {
                Row(
                    modifier = Modifier.ink { navigator.go(Place.Person(author.handle)) }.heightIn(min = 44.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Avatar(author.avatarUrl, author.handle, 24.dp)
                    Text(author.name, style = Type.small)
                }
            }
            Dim(localDate(comment.createdAt))
        }
        Text(wordsOf(comment) { navigator.go(Place.Person(it)) })
        if (onReply == null && onDelete == null && onMore == null) return@Column
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            val shifted = Modifier.offset(x = (-10).dp)
            if (onReply != null) Button("回覆", onReply, shifted, Look.Quiet, isSmall = true)
            if (onDelete != null) Button("刪除", onDelete, shifted, Look.Quiet, isSmall = true)
            Spacer(Modifier.weight(1f))
            if (onMore != null) IconButton(Glyph.More, "${author.name} 的更多選項", onMore)
        }
    }
}

@Composable
private fun wordsOf(comment: Comment, onPerson: (String) -> Unit) = LocalPalette.current.accent.let { accent ->
    remember(comment, accent) {
        buildAnnotatedString {
            for ((text, mentioned) in splitMentions(comment.content, comment.mentions)) {
                if (mentioned == null) append(text) else {
                    val link = LinkAnnotation.Clickable(mentioned.handle, TextLinkStyles(SpanStyle(accent))) { onPerson(mentioned.handle) }
                    withLink(link) { append(text) }
                }
            }
        }
    }
}
