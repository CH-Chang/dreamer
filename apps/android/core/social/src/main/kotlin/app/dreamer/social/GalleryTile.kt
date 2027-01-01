package app.dreamer.social

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.dreamer.data.ArtworkKind
import app.dreamer.data.Picture
import app.dreamer.engraving.Cover
import app.dreamer.engraving.CoverKind
import app.dreamer.engraving.LocalCalm
import app.dreamer.engraving.coverOf
import app.dreamer.ui.Glyph
import app.dreamer.ui.Icon
import app.dreamer.ui.LocalIsWide
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Skeleton
import app.dreamer.ui.Text
import app.dreamer.ui.Tide
import app.dreamer.ui.Type
import app.dreamer.ui.dreamPicture
import app.dreamer.ui.ink
import app.dreamer.ui.openPage
import coil3.compose.AsyncImage
import coil3.compose.AsyncImagePainter
import kotlinx.coroutines.delay

private const val STAGGER_MS = 45L
private const val RISE_MS = 450
private const val PREVIEW_DELAY_MS = 400L
private val upper = BiasAlignment(0f, -0.4f)

internal class Rise(private val risen: HashSet<String>) {
    private var last = 0L

    fun hasRisen(id: String) = id in risen

    fun waitFor(id: String): Long {
        val now = System.currentTimeMillis()
        last = maxOf(now, last + STAGGER_MS)
        risen += id
        return last - now
    }
}

@Composable
internal fun TileView(tile: Tile, rise: Rise, onOpen: (Tile) -> Unit) {
    val isCalm = LocalCalm.current
    val age = remember(tile.id) { Animatable(if (isCalm || rise.hasRisen(tile.id)) 1f else 0f) }
    LaunchedEffect(tile.id) {
        if (age.value == 1f) return@LaunchedEffect
        delay(rise.waitFor(tile.id))
        age.animateTo(1f, tween(RISE_MS, easing = Tide))
    }
    var isPointed by remember { mutableStateOf(false) }
    val lift = animateFloatAsState(if (isPointed) 4f else 0f, tween(RISE_MS, easing = Tide), label = "lift")
    val context = LocalContext.current
    val name = when (tile) {
        is Tile.OfAd -> "廣告 ${tile.ad.title}"
        is Tile.OfDream -> nameOf(tile)
    }
    val open = { if (tile is Tile.OfAd) context.openPage(tile.ad.address) else onOpen(tile) }
    Box(
        Modifier
            .fillMaxSize()
            .graphicsLayer {
                alpha = age.value
                translationY = (16 * (1 - age.value) - lift.value).dp.toPx()
            }
            .onPointed { isPointed = it }
            .ink(RectangleShape, depth = 0.95f, onClick = open)
            .background(LocalPalette.current.raised)
            .clearAndSetSemantics {
                contentDescription = name
                role = Role.Button
                onClick { open(); true }
            },
    ) {
        when (tile) {
            is Tile.OfAd -> AdFace(tile.ad, isPointed)
            is Tile.OfDream -> DreamFace(tile, isPointed)
        }
    }
}

private fun nameOf(tile: Tile.OfDream) = buildString {
    append(tile.name)
    when (tile.cover?.kind) {
        ArtworkKind.Comic -> append(" 漫畫")
        ArtworkKind.Video -> append(" 影片")
        null -> Unit
    }
    if (tile.isPrivate) append("，私人")
}

@Composable
private fun BoxScope.DreamFace(tile: Tile.OfDream, isPointed: Boolean) {
    var hasFailed by remember(tile.cover?.url) { mutableStateOf(false) }
    Box(Modifier.fillMaxSize().dreamPicture(tile.id)) {
        if (tile.cover != null && !hasFailed) Thumbnail(tile.cover.url) { hasFailed = true }
        else Scrap(remember(tile) { coverOf(tile.title, tile.description, tile.id) }, tile.id, tile.name, tile.author, tile.excerpt)
    }
    if (tile.cover != null && !hasFailed) {
        if (tile.cover.kind == ArtworkKind.Video) Preview(tile.cover.url, isPointed)
        Caption(tile.name, tile.author, isPointed)
    }
    if (tile.cover?.kind == ArtworkKind.Video) Mark(Glyph.Play, Modifier.align(Alignment.TopEnd))
    if (tile.isPrivate) Mark(Glyph.Lock, Modifier.align(Alignment.TopStart))
}

@Composable
private fun Preview(url: String, isPointed: Boolean) {
    var isPlaying by remember { mutableStateOf(false) }
    LaunchedEffect(isPointed) {
        if (isPointed) delay(PREVIEW_DELAY_MS)
        isPlaying = isPointed
    }
    if (isPlaying) Film(
        source = url,
        isPlaying = true,
        modifier = Modifier.fillMaxSize(),
        isMuted = true,
        isLooping = true,
        scale = ContentScale.Crop,
        alignment = upper,
    )
}

@Composable
private fun BoxScope.Caption(title: String, author: String?, isShown: Boolean) =
    AnimatedVisibility(isShown, Modifier.align(Alignment.BottomCenter), fadeIn(tween(250)), fadeOut(tween(250))) {
        val palette = LocalPalette.current
        val shade = Brush.verticalGradient(0f to Color.Transparent, 0.6f to palette.ground.copy(alpha = 0.92f))
        Column(Modifier.fillMaxWidth().background(shade).padding(start = 12.dp, top = 34.dp, end = 12.dp, bottom = 8.dp)) {
            Text(title, style = Type.strong.copy(fontSize = Type.small.fontSize), maxLines = 2)
            if (author != null) Text(author, style = Type.small, color = palette.accent, maxLines = 1)
        }
    }

private fun Modifier.onPointed(onChange: (Boolean) -> Unit) = pointerInput(Unit) {
    awaitPointerEventScope {
        while (true) {
            val event = awaitPointerEvent()
            if (event.changes.none { it.type == PointerType.Mouse }) continue
            if (event.type == PointerEventType.Enter) onChange(true)
            if (event.type == PointerEventType.Exit) onChange(false)
        }
    }
}

@Composable
private fun Thumbnail(url: String, onFailed: () -> Unit) {
    var isReady by remember(url) { mutableStateOf(false) }
    if (!isReady) Skeleton(Modifier.fillMaxSize())
    AsyncImage(
        model = remember(url) { Picture(url, isThumbnail = true) },
        contentDescription = null,
        modifier = Modifier.fillMaxSize(),
        onState = {
            if (it is AsyncImagePainter.State.Success) isReady = true
            if (it is AsyncImagePainter.State.Error) onFailed()
        },
        alignment = upper,
        contentScale = ContentScale.Crop,
    )
}

@Composable
private fun BoxScope.AdFace(ad: Ad, isPointed: Boolean) {
    if (ad.picture == null) Scrap(CoverKind.Night, ad.title, ad.title, ad.sponsor)
    else AsyncImage(ad.picture, null, Modifier.fillMaxSize(), alignment = upper, contentScale = ContentScale.Crop)
    if (ad.picture != null) Caption(ad.title, ad.sponsor, isPointed)
    val palette = LocalPalette.current
    Text(
        "廣告",
        Modifier.padding(6.dp).background(palette.veil, RoundedCornerShape(16.dp)).padding(horizontal = 8.dp, vertical = 2.dp),
        Type.small,
        palette.accentBright,
    )
}

@Composable
private fun Scrap(kind: CoverKind, seed: String, title: String, author: String?, excerpt: String = "") {
    val palette = LocalPalette.current
    Column(Modifier.fillMaxSize().background(palette.panel).padding(bottom = 8.dp)) {
        Cover(kind, seed, Modifier.weight(1f).fillMaxWidth().padding(bottom = 8.dp))
        Text(title, Modifier.padding(horizontal = 8.dp), Type.strong.copy(fontSize = Type.small.fontSize), maxLines = 1)
        if (excerpt.isNotEmpty() && LocalIsWide.current) {
            Text(excerpt, Modifier.padding(horizontal = 8.dp), Type.small, palette.dim, maxLines = 1)
        }
        if (author != null) Text(author, Modifier.padding(horizontal = 8.dp), Type.small, palette.accent, maxLines = 1)
    }
}

@Composable
private fun Mark(glyph: Glyph, modifier: Modifier, size: Dp = 24.dp) {
    val palette = LocalPalette.current
    Box(modifier.padding(6.dp).size(size).background(palette.veil, CircleShape), Alignment.Center) {
        Icon(glyph, size = 13.dp, color = palette.accentBright)
    }
}
