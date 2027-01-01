package app.dreamer.messages

import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.compose.PlayerSurface
import androidx.media3.ui.compose.SURFACE_TYPE_TEXTURE_VIEW
import androidx.media3.ui.compose.modifiers.resizeWithContentScale
import androidx.media3.ui.compose.state.rememberPresentationState
import app.dreamer.social.rememberPlayer
import app.dreamer.ui.DreamPulse
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.ink

@Composable
@OptIn(UnstableApi::class)
internal fun VideoPlayer(
    source: String,
    name: String,
    modifier: Modifier = Modifier,
    startsAtOnce: Boolean = true,
    onFailed: () -> Unit = {},
) {
    val player = rememberPlayer(source)
    val voice = LocalVoice.current
    val fail by rememberUpdatedState(onFailed)
    val presentation = rememberPresentationState(player)
    var isPlaying by remember { mutableStateOf(startsAtOnce) }
    var isWaiting by remember { mutableStateOf(true) }
    var position by remember { mutableFloatStateOf(0f) }
    var length by remember { mutableFloatStateOf(0f) }
    DisposableEffect(player) {
        val listener = object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                isWaiting = state == Player.STATE_BUFFERING || state == Player.STATE_IDLE
                if (player.duration > 0) length = player.duration / 1000f
                if (state != Player.STATE_ENDED) return
                isPlaying = false
                player.seekTo(0)
                position = 0f
            }

            override fun onPlayerError(error: PlaybackException) = fail()
        }
        player.addListener(listener)
        onDispose { player.removeListener(listener) }
    }
    LifecycleStartEffect(player) { onStopOrDispose { isPlaying = false } }
    LaunchedEffect(player, isPlaying) {
        player.playWhenReady = isPlaying
        if (isPlaying) voice.pause()
        while (isPlaying) withFrameMillis { position = player.currentPosition / 1000f }
    }
    Box(modifier.ink { isPlaying = !isPlaying }.semantics { contentDescription = name }, Alignment.Center) {
        PlayerSurface(
            player,
            Modifier.resizeWithContentScale(ContentScale.Fit, presentation.videoSizeDp),
            SURFACE_TYPE_TEXTURE_VIEW,
        )
        if (isWaiting) DreamPulse()
        Row(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .background(LocalPalette.current.ground.copy(alpha = 0.7f))
                .padding(end = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(if (isPlaying) Glyph.Pause else Glyph.Play, if (isPlaying) "暫停" else "播放", { isPlaying = !isPlaying })
            Track("${name}的播放位置", { if (length > 0) position / length else 0f }, Modifier.weight(1f)) {
                position = it * length
                player.seekTo((position * 1000).toLong())
            }
            PlayedTime { position.toInt() }
        }
    }
}
