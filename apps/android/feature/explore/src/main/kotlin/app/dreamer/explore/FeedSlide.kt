package app.dreamer.explore

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import app.dreamer.data.Artwork
import app.dreamer.data.ArtworkKind
import app.dreamer.data.Dream
import app.dreamer.engraving.LocalCalm
import app.dreamer.social.Ad
import app.dreamer.ui.Avatar
import app.dreamer.ui.Button
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.Icon
import app.dreamer.ui.LocalDock
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Place
import app.dreamer.ui.Side
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.dreamPicture
import app.dreamer.ui.ink
import app.dreamer.ui.kindChoices
import app.dreamer.ui.openPage
import app.dreamer.ui.share
import kotlin.math.abs

private const val GONE_AT = 0.64f
private const val SILENT_AT = 0.38f

private fun Modifier.sinking(offset: () -> Float) = graphicsLayer {
    val away = offset()
    val shown = if (away > 0) 1 - away / GONE_AT else 1 + away
    alpha = shown.coerceIn(0f, 1f)
    transformOrigin = TransformOrigin(0.5f, 0.9f)
    scaleX = 0.96f + 0.04f * alpha
    scaleY = scaleX
    if (away > 0) translationY = size.height * 0.96f * (away / GONE_AT).coerceAtMost(1f)
}

private fun Modifier.whispering(offset: () -> Float) = graphicsLayer { alpha = (1 - abs(offset()) / SILENT_AT).coerceIn(0f, 1f) }

@Composable
private fun shaded(style: TextStyle) = style.copy(shadow = Shadow(LocalPalette.current.ground, blurRadius = 14f))

@Composable
internal fun DreamSlide(
    dream: Dream,
    cover: Artwork?,
    address: String,
    offset: () -> Float,
    isCurrent: Boolean,
    isMuted: Boolean,
    onToggleSound: () -> Unit,
    onRead: () -> Unit,
    onComments: () -> Unit,
) = Box(Modifier.fillMaxSize()) {
    val isCalm = LocalCalm.current
    val navigator = LocalNavigator.current
    val context = LocalContext.current
    var isHeld by remember(isCalm) { mutableStateOf(isCalm) }
    LaunchedEffect(isCurrent) { if (!isCurrent) isHeld = isCalm }
    val art = Modifier.fillMaxSize().sinking(offset).then(if (isCurrent) Modifier.dreamPicture(dream.id) else Modifier)
    val title = dream.title.ifEmpty { "無標題" }
    val open = { navigator.go(Place.Dream(dream.id)) }
    if (cover == null) FeedText(dream, art)
    else FeedMedia(cover, title, isCurrent && !isHeld, isMuted, { isHeld = !isHeld }, art)
    Caption(offset) {
        dream.author?.let { author ->
            Row(
                modifier = Modifier.ink { navigator.go(Place.Person(author.handle)) }.heightIn(min = 44.dp),
                horizontalArrangement = Arrangement.spacedBy(9.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Avatar(author.avatarUrl, author.handle)
                Text(author.name, Modifier.weight(1f, fill = false), shaded(Type.body), maxLines = 1)
                Text("@${author.handle}", style = shaded(Type.small), color = LocalPalette.current.dim, maxLines = 1)
            }
        }
        Box(Modifier.ink(onClick = open).heightIn(min = 44.dp), Alignment.CenterStart) {
            Text(title, style = shaded(Type.head), maxLines = 2)
        }
        if (cover != null) Text(dream.description, Modifier.widthIn(max = 420.dp), shaded(Type.body), maxLines = 2)
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
            val palette = LocalPalette.current
            Text(monthDay(dream.date), style = shaded(Type.small), color = palette.dim)
            Text(kindChoices.first { it.value == dream.kind }.label, style = shaded(Type.small), color = palette.dim)
            Box(Modifier.ink(onClick = onRead).defaultMinSize(44.dp, 44.dp), Alignment.Center) {
                Text("看全文", style = shaded(Type.small), color = palette.accent)
            }
        }
    }
    Column(
        modifier = Modifier
            .align(Alignment.BottomEnd)
            .whispering(offset)
            .padding(end = 8.dp, bottom = LocalDock.current + 8.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        val count = dream.commentCount
        Deed(Glyph.Comment, if (count > 0) "$count" else "留言", if (count > 0) "看留言，$count 則" else "看留言", onComments)
        if (cover?.kind == ArtworkKind.Video) Deed(
            glyph = if (isMuted) Glyph.Mute else Glyph.Sound,
            label = "聲音",
            name = if (isMuted) "開啟聲音" else "關閉聲音",
            onClick = onToggleSound,
        )
        Deed(Glyph.Share, "分享") { context.share("${shareText(dream)}\n$address") }
        Deed(Glyph.Open, "夢境頁", onClick = open)
    }
}

private fun shareText(dream: Dream) = "我做了一個夢⋯\n${dream.description.take(100)}\n\n#夢貘"

@Composable
private fun Caption(offset: () -> Float, content: @Composable ColumnScope.() -> Unit) = Box(Modifier.fillMaxSize()) {
    Column(
        modifier = Modifier
            .align(Alignment.BottomStart)
            .whispering(offset)
            .fillMaxWidth()
            .padding(start = Side, end = 84.dp, bottom = LocalDock.current + 8.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
        content = content,
    )
}

@Composable
private fun Deed(glyph: Glyph, label: String, name: String = label, onClick: () -> Unit) = Column(
    modifier = Modifier.ink(onClick = onClick).defaultMinSize(56.dp, 56.dp).semantics(mergeDescendants = true) { contentDescription = name },
    verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    Icon(glyph, size = 24.dp)
    Text(label, style = shaded(Type.small))
}

@Composable
internal fun AdSlide(ad: Ad, offset: () -> Float) = Box(Modifier.fillMaxSize()) {
    val context = LocalContext.current
    AdArt(ad, Modifier.fillMaxSize().sinking(offset))
    Caption(offset) {
        Row(
            modifier = Modifier.heightIn(min = 44.dp),
            horizontalArrangement = Arrangement.spacedBy(9.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Avatar("", ad.sponsor)
            Text(ad.sponsor, style = shaded(Type.body))
            Text("廣告", style = shaded(Type.small), color = LocalPalette.current.dim)
        }
        Heading(ad.title, style = shaded(Type.head))
        if (ad.picture != null) Text(ad.text, style = shaded(Type.body), maxLines = 2)
        Button(ad.action, { context.openPage(ad.address) }, Modifier.padding(top = 8.dp))
    }
}
