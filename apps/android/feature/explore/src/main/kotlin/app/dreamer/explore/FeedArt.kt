package app.dreamer.explore

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import app.dreamer.data.Artwork
import app.dreamer.data.ArtworkKind
import app.dreamer.data.Dream
import app.dreamer.data.Picture
import app.dreamer.engraving.Cover
import app.dreamer.engraving.CoverKind
import app.dreamer.engraving.coverOf
import app.dreamer.social.Ad
import app.dreamer.social.Film
import app.dreamer.ui.DreamPulse
import app.dreamer.ui.Glyph
import app.dreamer.ui.Icon
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalDock
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Side
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.ink
import coil3.compose.AsyncImage
import coil3.compose.AsyncImagePainter

private const val UNREADABLE = "無法顯示這個檔案，請重試"
private val upper = BiasAlignment(0f, -0.24f)

@Composable
private fun Modifier.shaded(): Modifier {
    val ground = LocalPalette.current.ground
    return drawWithContent {
        drawContent()
        drawRect(Brush.verticalGradient(0f to ground.copy(alpha = 0.72f), 1f to Color.Transparent, endY = 96.dp.toPx()))
        scale(1f, 17f / 9, Offset(size.width, size.height * 0.78f)) {
            val center = Offset(size.width, size.height * 0.78f)
            val reach = 144.dp.toPx()
            drawCircle(
                Brush.radialGradient(0.3f to ground.copy(alpha = 0.8f), 1f to Color.Transparent, center = center, radius = reach),
                reach,
                center,
            )
        }
        drawRect(Brush.verticalGradient(0.46f to Color.Transparent, 0.69f to ground.copy(alpha = 0.78f), 0.84f to ground))
    }
}

@Composable
internal fun FeedMedia(
    artwork: Artwork,
    title: String,
    isPlaying: Boolean,
    isMuted: Boolean,
    onToggle: () -> Unit,
    modifier: Modifier,
) = Box(modifier) {
    Box(Modifier.fillMaxSize().shaded()) {
        val isVideo = artwork.kind == ArtworkKind.Video
        val frame = Modifier.fillMaxSize().padding(bottom = LocalDock.current)
        val thumbnail = remember(artwork.url) { Picture(artwork.url, isThumbnail = true) }
        AsyncImage(thumbnail, null, Modifier.fillMaxSize(), alpha = 0.22f, contentScale = ContentScale.Crop)
        AsyncImage(thumbnail, null, frame, alignment = upper, contentScale = ContentScale.Fit)
        if (isVideo) Movie(artwork.url, isPlaying, isMuted, frame) else Comic(artwork.url, "${title}的漫畫", frame)
    }
    if (artwork.kind == ArtworkKind.Video) Box(
        Modifier.fillMaxSize().ink(depth = 1f, label = if (isPlaying) "暫停" else "播放", onClick = onToggle),
        Alignment.Center,
    ) {
        val palette = LocalPalette.current
        if (!isPlaying) Box(Modifier.size(76.dp).background(palette.veil, CircleShape), Alignment.Center) {
            Icon(Glyph.Play, size = 52.dp, color = palette.accentBright)
        }
    }
}

@Composable
private fun BoxScope.Comic(url: String, label: String, modifier: Modifier) {
    var attempt by remember(url) { mutableIntStateOf(0) }
    var state by remember(url, attempt) { mutableStateOf<AsyncImagePainter.State>(AsyncImagePainter.State.Empty) }
    val picture = remember(url, attempt) { Picture(url) }
    AsyncImage(picture, label, modifier, onState = { state = it }, alignment = upper, contentScale = ContentScale.Fit)
    when (state) {
        is AsyncImagePainter.State.Error -> LoadError(UNREADABLE, { attempt++ }, Modifier.align(Alignment.Center))
        is AsyncImagePainter.State.Loading -> DreamPulse("載入中", Modifier.align(Alignment.Center))
        else -> Unit
    }
}

@Composable
private fun BoxScope.Movie(url: String, isPlaying: Boolean, isMuted: Boolean, modifier: Modifier) {
    var hasFailed by remember(url) { mutableStateOf(false) }
    val progress = remember(url) { mutableFloatStateOf(0f) }
    if (hasFailed) return LoadError(UNREADABLE, { hasFailed = false }, Modifier.align(Alignment.Center))
    Film(
        source = url,
        isPlaying = isPlaying,
        modifier = modifier,
        isMuted = isMuted,
        isLooping = true,
        alignment = upper,
        onProgress = { progress.floatValue = it },
        onFailed = { hasFailed = true },
    )
    val palette = LocalPalette.current
    Box(Modifier.align(Alignment.BottomStart).padding(bottom = LocalDock.current).fillMaxWidth().height(2.dp)) {
        Box(
            Modifier
                .fillMaxSize()
                .graphicsLayer {
                    scaleX = progress.floatValue
                    transformOrigin = TransformOrigin(0f, 0f)
                }
                .background(palette.accent),
        )
    }
}

@Composable
internal fun FeedText(dream: Dream, modifier: Modifier) = Excerpted(
    kind = remember(dream.id, dream.title, dream.description) { coverOf(dream.title, dream.description, dream.id) },
    seed = dream.id,
    text = remember(dream.description) { excerptOf(dream.description) },
    modifier = modifier,
)

@Composable
private fun Excerpted(kind: CoverKind, seed: String, text: String, modifier: Modifier) =
    Column(modifier.padding(bottom = LocalDock.current + 184.dp)) {
        Cover(kind, seed, Modifier.weight(1f).fillMaxWidth().padding(bottom = 24.dp))
        val accent = LocalPalette.current.accent
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(accent)) { append(text.take(1)) }
                append(text.drop(1))
            },
            Modifier.padding(start = Side, end = 84.dp).widthIn(max = 512.dp),
            Type.tale,
            maxLines = 5,
        )
    }

@Composable
internal fun AdArt(ad: Ad, modifier: Modifier) {
    if (ad.picture == null) return Excerpted(CoverKind.Night, ad.title, ad.text, modifier)
    Box(modifier.shaded()) {
        AsyncImage(ad.picture, null, Modifier.fillMaxSize(), alpha = 0.22f, contentScale = ContentScale.Crop)
        AsyncImage(ad.picture, null, Modifier.fillMaxSize(), alignment = upper, contentScale = ContentScale.Fit)
    }
}
