package app.dreamer.social

import android.content.Context
import androidx.annotation.OptIn
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.compose.PlayerSurface
import androidx.media3.ui.compose.SURFACE_TYPE_TEXTURE_VIEW
import androidx.media3.ui.compose.modifiers.resizeWithContentScale
import androidx.media3.ui.compose.state.rememberPresentationState
import app.dreamer.data.Picture
import app.dreamer.data.ServerAddress
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent
import okhttp3.OkHttpClient

@EntryPoint
@InstallIn(SingletonComponent::class)
internal interface FilmEntry {
    fun client(): OkHttpClient
    fun address(): ServerAddress
}

@OptIn(UnstableApi::class)
private fun Context.player(source: String): ExoPlayer {
    val entry = EntryPointAccessors.fromApplication(this, FilmEntry::class.java)
    val data = DefaultDataSource.Factory(this, OkHttpDataSource.Factory(entry.client()))
    val address = if (source.startsWith("drive://")) entry.address().picture(Picture(source)) else source
    return ExoPlayer.Builder(this)
        .setMediaSourceFactory(DefaultMediaSourceFactory(data))
        .build()
        .apply {
            setMediaItem(MediaItem.fromUri(address))
            prepare()
        }
}

@Composable
fun rememberPlayer(source: String): ExoPlayer {
    val context = LocalContext.current.applicationContext
    val player = remember(source) { context.player(source) }
    DisposableEffect(player) { onDispose { player.release() } }
    return player
}

@Composable
@OptIn(UnstableApi::class)
fun Film(
    source: String,
    isPlaying: Boolean,
    modifier: Modifier = Modifier,
    isMuted: Boolean = false,
    isLooping: Boolean = false,
    scale: ContentScale = ContentScale.Fit,
    alignment: Alignment = Alignment.Center,
    onProgress: (Float) -> Unit = {},
    onFailed: () -> Unit = {},
) {
    val player = rememberPlayer(source)
    val report by rememberUpdatedState(onProgress)
    val fail by rememberUpdatedState(onFailed)
    val presentation = rememberPresentationState(player)
    var isResumed by remember { mutableStateOf(false) }
    LifecycleResumeEffect(Unit) {
        isResumed = true
        onPauseOrDispose { isResumed = false }
    }
    DisposableEffect(player) {
        val listener = object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) = fail()
        }
        player.addListener(listener)
        onDispose { player.removeListener(listener) }
    }
    LaunchedEffect(player, isMuted, isLooping) {
        player.volume = if (isMuted) 0f else 1f
        player.repeatMode = if (isLooping) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_OFF
    }
    LaunchedEffect(player, isPlaying, isResumed) {
        player.playWhenReady = isPlaying && isResumed
        while (player.playWhenReady) withFrameMillis {
            val duration = player.duration
            if (duration > 0) report(player.currentPosition.toFloat() / duration)
        }
    }
    Box(modifier, alignment) {
        PlayerSurface(
            player = player,
            modifier = Modifier
                .resizeWithContentScale(scale, presentation.videoSizeDp)
                .graphicsLayer { alpha = if (presentation.coverSurface) 0f else 1f },
            surfaceType = SURFACE_TYPE_TEXTURE_VIEW,
        )
    }
}
