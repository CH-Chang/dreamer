package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import app.dreamer.social.rememberPlayer
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton

@Stable
internal class Voice {
    var source by mutableStateOf<String?>(null)
        private set
    var isPlaying by mutableStateOf(false)
    var position by mutableFloatStateOf(0f)
    var length by mutableFloatStateOf(0f)
    var failed by mutableStateOf<String?>(null)
    internal var player: Player? = null

    fun toggle(next: String) {
        if (source == next && failed != next) {
            isPlaying = !isPlaying
            return
        }
        if (source != next) open(next) else {
            failed = null
            player?.prepare()
        }
        isPlaying = true
    }

    private fun open(next: String) {
        failed = null
        isPlaying = false
        player = null
        position = 0f
        length = 0f
        source = next
    }

    fun pause() {
        isPlaying = false
    }

    fun seek(next: String, seconds: Float) {
        if (source != next) open(next)
        position = seconds
        player?.seekTo((seconds * 1000).toLong())
    }
}

internal val LocalVoice = staticCompositionLocalOf { Voice() }

@Composable
internal fun VoiceHost(content: @Composable () -> Unit) {
    val voice = remember { Voice() }
    voice.source?.let { VoicePlayer(it, voice) }
    LifecycleStartEffect(voice) { onStopOrDispose { voice.pause() } }
    CompositionLocalProvider(LocalVoice provides voice, content = content)
}

@Composable
private fun VoicePlayer(source: String, voice: Voice) {
    val player = rememberPlayer(source)
    DisposableEffect(player) {
        voice.player = player
        if (voice.position > 0) player.seekTo((voice.position * 1000).toLong())
        val listener = object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                if (player.duration > 0) voice.length = player.duration / 1000f
                if (state != Player.STATE_ENDED) return
                voice.pause()
                voice.seek(source, 0f)
            }

            override fun onPlayerError(error: PlaybackException) {
                voice.pause()
                voice.failed = source
            }
        }
        player.addListener(listener)
        onDispose {
            player.removeListener(listener)
            if (voice.player === player) voice.player = null
        }
    }
    LaunchedEffect(player, voice.isPlaying) {
        player.playWhenReady = voice.isPlaying
        while (voice.isPlaying) withFrameMillis { if (voice.player === player) voice.position = player.currentPosition / 1000f }
    }
}

@Composable
internal fun AudioPlayer(source: String, name: String, seconds: Number, modifier: Modifier = Modifier) {
    val voice = LocalVoice.current
    val isMine = voice.source == source
    val isPlaying = isMine && voice.isPlaying
    val length = if (isMine && voice.length > 0) voice.length else seconds.toFloat().coerceAtLeast(1f)
    Row(modifier.widthIn(max = 256.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        IconButton(
            if (isPlaying) Glyph.Pause else Glyph.Play,
            (if (isPlaying) "暫停" else "播放") + name,
            { voice.toggle(source) },
        )
        Track(
            label = "${name}的播放位置",
            share = { if (isMine) voice.position / length else 0f },
            modifier = Modifier.weight(1f),
            isEnabled = isMine || seconds.toFloat() > 0,
            onSeek = { voice.seek(source, it * length) },
        )
        PlayedTime { if (isMine && (voice.isPlaying || voice.position > 0)) voice.position.toInt() else length.toInt() }
    }
}

@Composable
internal fun PlayedTime(seconds: () -> Int) {
    val shown by remember(seconds) { derivedStateOf(seconds) }
    Dim(clockLength(shown))
}
