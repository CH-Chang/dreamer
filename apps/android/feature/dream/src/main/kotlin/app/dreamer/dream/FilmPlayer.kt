package app.dreamer.dream

import android.text.format.DateUtils
import androidx.annotation.OptIn
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.compose.PlayerSurface
import androidx.media3.ui.compose.SURFACE_TYPE_TEXTURE_VIEW
import androidx.media3.ui.compose.modifiers.resizeWithContentScale
import androidx.media3.ui.compose.state.rememberPresentationState
import app.dreamer.social.rememberPlayer
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import java.io.File
import kotlinx.coroutines.delay

private const val TICK_MS = 100L
private const val HIDE_AFTER_MS = 2_500L
private val paper = Color(0xFFECE5D4)
private val shade = Color(0x99080B12)

@Composable
@OptIn(UnstableApi::class)
internal fun FilmPlayer(
    file: File,
    label: String,
    modifier: Modifier = Modifier,
    isFramed: Boolean = false,
    isPaused: Boolean = false,
    startsAlone: Boolean = false,
    onFailed: () -> Unit,
    onReady: () -> Unit = {},
) {
    val player = rememberPlayer(remember(file) { file.toURI().toString() })
    val presentation = rememberPresentationState(player)
    var isPlaying by remember(player) { mutableStateOf(false) }
    var showsControls by remember { mutableStateOf(true) }
    val fail by rememberUpdatedState(onFailed)
    val ready by rememberUpdatedState(onReady)
    DisposableEffect(player) {
        val listener = object : Player.Listener {
            override fun onIsPlayingChanged(isPlayingNow: Boolean) {
                isPlaying = isPlayingNow
            }

            override fun onPlaybackStateChanged(state: Int) {
                if (state == Player.STATE_READY) ready()
            }

            override fun onPlayerError(error: PlaybackException) = fail()
        }
        player.addListener(listener)
        player.playWhenReady = startsAlone
        onDispose { player.removeListener(listener) }
    }
    LaunchedEffect(isPaused) { if (isPaused) player.pause() }
    LifecycleResumeEffect(player) { onPauseOrDispose { player.pause() } }
    LaunchedEffect(isPlaying, showsControls) {
        if (!isPlaying || !showsControls) return@LaunchedEffect
        delay(HIDE_AFTER_MS)
        showsControls = false
    }
    val ratio = presentation.videoSizeDp?.takeIf { it.height > 0 }?.let { it.width / it.height } ?: (16f / 9)
    Box(
        modifier
            .then(if (isFramed) Modifier.aspectRatio(ratio) else Modifier)
            .semantics { contentDescription = label }
            .pointerInput(Unit) { detectTapGestures { showsControls = !showsControls } },
        Alignment.Center,
    ) {
        PlayerSurface(player, Modifier.resizeWithContentScale(ContentScale.Fit, presentation.videoSizeDp), SURFACE_TYPE_TEXTURE_VIEW)
        AnimatedVisibility(showsControls || !isPlaying, Modifier.align(Alignment.BottomCenter), fadeIn(), fadeOut()) {
            Controls(player, isPlaying)
        }
    }
}

@Composable
private fun Controls(player: ExoPlayer, isPlaying: Boolean) {
    var position by remember(player) { mutableLongStateOf(player.currentPosition) }
    LaunchedEffect(player, isPlaying) {
        do {
            position = player.currentPosition
            delay(TICK_MS)
        } while (isPlaying)
    }
    Row(Modifier.fillMaxWidth().background(shade).padding(end = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(
            glyph = if (isPlaying) Glyph.Pause else Glyph.Play,
            label = if (isPlaying) "暫停" else "播放",
            onClick = {
                if (isPlaying) player.pause() else {
                    if (player.playbackState == Player.STATE_ENDED) player.seekTo(0)
                    player.play()
                }
            },
            color = paper,
        )
        SeekBar({ position }, { player.duration.coerceAtLeast(0) }) {
            player.seekTo(it)
            position = it
        }
        Clock({ position }, { player.duration.coerceAtLeast(0) })
    }
}

@Composable
private fun Clock(position: () -> Long, duration: () -> Long) {
    val seconds = position() / 1000
    Text(
        "${DateUtils.formatElapsedTime(seconds)} / ${DateUtils.formatElapsedTime(duration() / 1000)}",
        Modifier.padding(start = 12.dp),
        Type.small,
        paper,
    )
}

@Composable
private fun RowScope.SeekBar(position: () -> Long, duration: () -> Long, onSeek: (Long) -> Unit) {
    val accent = LocalPalette.current.accent
    val seek by rememberUpdatedState(onSeek)
    fun share() = if (duration() == 0L) 0f else (position().toFloat() / duration()).coerceIn(0f, 1f)
    Canvas(
        Modifier
            .weight(1f)
            .height(44.dp)
            .semantics {
                contentDescription = "播放進度"
                progressBarRangeInfo = ProgressBarRangeInfo(share(), 0f..1f)
                setProgress {
                    seek((duration() * it).toLong())
                    true
                }
            }
            .pointerInput(Unit) { detectTapGestures { seek((duration() * it.x / size.width).toLong()) } }
            .pointerInput(Unit) {
                detectHorizontalDragGestures { change, _ ->
                    change.consume()
                    seek((duration() * (change.position.x / size.width).coerceIn(0f, 1f)).toLong())
                }
            },
    ) {
        val line = 2.dp.toPx()
        val top = (size.height - line) / 2
        val reached = size.width * share()
        drawRect(paper.copy(alpha = 0.35f), Offset(0f, top), Size(size.width, line))
        drawRect(accent, Offset(0f, top), Size(reached, line))
        drawCircle(accent, 5.dp.toPx(), Offset(reached, size.height / 2))
    }
}
