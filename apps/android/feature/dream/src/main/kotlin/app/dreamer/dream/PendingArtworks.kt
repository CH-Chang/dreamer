package app.dreamer.dream

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Action
import app.dreamer.data.Artwork
import app.dreamer.data.ArtworkProgress
import app.dreamer.data.ArtworkState
import app.dreamer.data.Dream
import app.dreamer.data.GenerationPhase
import app.dreamer.data.Visibility
import app.dreamer.data.isWaitingForVideo
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.DreamPulse
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Look
import app.dreamer.ui.Rows
import app.dreamer.ui.Rule
import app.dreamer.ui.Text
import app.dreamer.ui.localDate
import app.dreamer.ui.localTime
import java.time.Duration
import java.time.Instant

private val patience = Duration.ofMinutes(30)

internal fun describe(item: ArtworkProgress): String {
    val name = item.artwork.kind.label
    val message = item.generation?.message.orEmpty()
    return when (item.state) {
        ArtworkState.Busy ->
            if (item.generation?.phase == GenerationPhase.Saving) "${name}完成了，正在存進你的 Google Drive" else "${name}製作中"
        ArtworkState.Blocked -> message
        ArtworkState.Unsaved -> "${name}完成了，但還沒存好。$message"
        ArtworkState.Interrupted -> "${name}可能正在其他裝置製作，或已經中斷"
        ArtworkState.Failed -> "${name}生成失敗。$message"
    }
}

@Composable
private fun Act(label: String, action: Action, look: Look = Look.Quiet, modifier: Modifier = Modifier, work: suspend () -> Unit) {
    val progress by action.state.collectAsStateWithLifecycle()
    Button(label, { action.run(work) }, modifier, look, isBusy = progress.isBusy, hasFailed = progress.notice != null, isSmall = true)
}

@Composable
private fun Errors(vararg actions: Action) {
    val notice = actions.map { it.state.collectAsStateWithLifecycle().value.notice }.firstNotNullOfOrNull { it }
    ErrorText(notice)
}

@Composable
internal fun UnfinishedArtworks(items: List<ArtworkProgress>, dream: Dream, viewModel: ArtViewModel) = Rows {
    for (item in items) key(item.artwork.id) {
        Unfinished(item, dream, viewModel)
        Rule()
    }
}

@Composable
private fun Unfinished(item: ArtworkProgress, dream: Dream, viewModel: ArtViewModel) =
    Column(Modifier.padding(vertical = 12.dp), Arrangement.spacedBy(8.dp)) {
        val (proceed, abandon, generate) = remember { List(3) { viewModel.action() } }
        val artwork = item.artwork
        val state = item.state
        val canProceed = state == ArtworkState.Blocked || state == ArtworkState.Unsaved
        val isSlow = remember(artwork.id, state) {
            state == ArtworkState.Busy && artwork.isWaitingForVideo &&
                Duration.between(Instant.parse(artwork.createdAt), Instant.now()) > patience
        }
        Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
            if (state == ArtworkState.Busy) DreamPulse(describe(item)) else Text(describe(item))
            Dim(localTime(artwork.createdAt))
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            if (canProceed) Act(if (state == ArtworkState.Blocked) "授權並繼續" else "重新儲存", proceed, Look.Ghost) {
                viewModel.proceed(artwork)
            }
            if (canProceed || isSlow || state == ArtworkState.Interrupted) Act("放棄", abandon) { viewModel.abandon(artwork) }
            if (state == ArtworkState.Failed) Act("再試一次", generate, Look.Ghost) { viewModel.generate(dream, artwork.kind) }
        }
        Errors(proceed, abandon, generate)
    }

@Composable
internal fun LostArtworks(artworks: List<Artwork>, dream: Dream, viewModel: ArtViewModel) = Rows {
    for (artwork in artworks) key(artwork.id) {
        Lost(artwork, dream, viewModel)
        Rule()
    }
}

@Composable
private fun Lost(artwork: Artwork, dream: Dream, viewModel: ArtViewModel) =
    Column(Modifier.padding(vertical = 12.dp), Arrangement.spacedBy(8.dp)) {
        val (restore, generate, remove) = remember { List(3) { viewModel.action() } }
        val comfort = if (dream.visibility == Visibility.Private) "這個夢現在是私人的，文字都還在，你可以再公開。" else ""
        Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(4.dp)) {
            Text("${artwork.kind.label}已遺失")
            Dim("在你的 Google 雲端硬碟找不到 ${localDate(artwork.createdAt)} 的檔案，可能已被刪除，或取消了分享。$comfort")
        }
        FlowRow(Modifier.offset(x = (-10).dp), Arrangement.spacedBy(4.dp)) {
            Act("重新檢查", restore) { viewModel.restore(artwork) }
            Act("重新生成", generate) { viewModel.generate(dream, artwork.kind) }
            Act("移除紀錄", remove) { viewModel.remove(artwork) }
        }
        Errors(restore, generate, remove)
    }
