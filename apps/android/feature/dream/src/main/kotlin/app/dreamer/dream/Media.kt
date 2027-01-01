package app.dreamer.dream

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.dp
import app.dreamer.data.Artwork
import app.dreamer.data.ArtworkKind
import app.dreamer.data.isGone
import app.dreamer.data.notice
import app.dreamer.engraving.LocalScene
import app.dreamer.ui.DreamPulse
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Tide
import app.dreamer.ui.ink
import coil3.compose.AsyncImage
import java.io.File
import kotlin.math.roundToInt
import kotlinx.coroutines.CancellationException

private const val UNREADABLE = "無法顯示這個檔案，請重試"

@Stable
internal class MediaState(private val source: String) {
    var file by mutableStateOf<File?>(null)
        private set
    var notice by mutableStateOf<String?>(null)
        private set
    var isGone by mutableStateOf(false)
        private set
    var attempt by mutableIntStateOf(0)
        private set
    private var percent by mutableIntStateOf(0)

    val waitingText get() = if (percent == 0) "載入中" else "載入中 $percent%"

    suspend fun load(viewModel: ArtViewModel) {
        try {
            file = viewModel.file(source) { percent = (it * 100).roundToInt() }
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            isGone = error.isGone
            notice = error.notice
        }
    }

    fun fail() {
        notice = UNREADABLE
    }

    fun retry() {
        file = null
        notice = null
        percent = 0
        attempt++
    }
}

@Composable
internal fun rememberMedia(source: String, viewModel: ArtViewModel): MediaState {
    val media = remember(source) { MediaState(source) }
    LaunchedEffect(media, media.attempt) { media.load(viewModel) }
    return media
}

@Composable
internal fun ArtworkCard(artwork: Artwork, title: String, isPaused: Boolean, viewModel: ArtViewModel, onEnlarge: () -> Unit) {
    val media = rememberMedia(artwork.url, viewModel)
    val notice = media.notice
    if (media.isGone && !artwork.isMine) return
    if (notice != null) return LoadError(notice, media::retry)
    val scene = LocalScene.current
    val reveal = remember(artwork.id) { Animatable(0f) }
    var isShown by remember(artwork.id) { mutableStateOf(false) }
    var center by remember { mutableStateOf(Offset.Zero) }
    val tallest = LocalWindowInfo.current.containerDpSize.height * 0.8f
    LaunchedEffect(isShown) {
        if (!isShown) return@LaunchedEffect
        scene.pulse(center, 1.6)
        reveal.animateTo(1f, tween(1_200, easing = Tide))
    }
    Print(isShown, media, Modifier.onGloballyPositioned { center = it.boundsInWindow().center }) { file ->
        val shown = Modifier.heightIn(max = tallest).drawWithContent {
            clipRect(bottom = size.height * reveal.value) { this@drawWithContent.drawContent() }
        }
        if (artwork.kind == ArtworkKind.Video) {
            FilmPlayer(file, "${title}的影片", shown, isFramed = true, isPaused = isPaused, onFailed = media::fail) { isShown = true }
        } else {
            AsyncImage(
                model = file,
                contentDescription = "${title}的漫畫",
                modifier = shown.fillMaxWidth().ink(depth = 1f, label = "放大檢視", onClick = onEnlarge),
                onSuccess = { isShown = true },
                onError = { media.fail() },
                contentScale = ContentScale.Fit,
            )
        }
    }
}

@Composable
private fun Print(isShown: Boolean, media: MediaState, modifier: Modifier, content: @Composable BoxScope.(File) -> Unit) {
    val blank = if (isShown) Modifier else Modifier.aspectRatio(3f / 4).background(LocalPalette.current.panel)
    Box(modifier.fillMaxWidth().clip(RoundedCornerShape(2.dp)).then(blank), Alignment.Center) {
        media.file?.let { content(it) }
        if (!isShown) DreamPulse(media.waitingText)
    }
}
