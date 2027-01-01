package app.dreamer.dream

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Artwork
import app.dreamer.data.ArtworkKind
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.DreamPulse
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.IconButton
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.localDate
import kotlinx.coroutines.launch

@Composable
internal fun ArtViewer(artworks: List<Artwork>, title: String, viewModel: ArtViewModel) = key(artworks.first().id) {
    var index by remember { mutableIntStateOf(0) }
    var isEnlarged by remember { mutableStateOf(false) }
    val artwork = artworks[index.coerceAtMost(artworks.lastIndex)]
    val name = title.ifEmpty { "夢境" }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        key(artwork.id) { ArtworkCard(artwork, name, isEnlarged, viewModel) { isEnlarged = true } }
        if (artworks.size > 1) Steps(index, artworks.size) { index = it }
        ArtActions(artwork, name, viewModel) { isEnlarged = true }
    }
    if (isEnlarged) Enlarged(artworks, index, name, viewModel, { index = it }) { isEnlarged = false }
}

@Composable
private fun Steps(index: Int, count: Int, onMove: (Int) -> Unit) =
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(16.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) {
        IconButton(Glyph.Prev, "上一個作品", { onMove(index - 1) }, isEnabled = index > 0)
        Dim("${index + 1} / $count")
        IconButton(Glyph.Next, "下一個作品", { onMove(index + 1) }, isEnabled = index < count - 1)
    }

@Composable
private fun ArtActions(artwork: Artwork, title: String, viewModel: ArtViewModel, onEnlarge: () -> Unit) = Column {
    val context = LocalContext.current
    val save = remember(artwork.id) { viewModel.action() }
    val share = remember(artwork.id) { viewModel.action() }
    val saving by save.state.collectAsStateWithLifecycle()
    val sharing by share.state.collectAsStateWithLifecycle()
    Dim("${artwork.kind.label} · ${localDate(artwork.createdAt)}")
    FlowRow {
        Button("放大檢視", onEnlarge, look = Look.Quiet, isSmall = true)
        Button(
            label = "下載",
            onClick = { save.run { viewModel.save(context, artwork, title) } },
            look = Look.Quiet,
            isBusy = saving.isBusy,
            hasFailed = saving.notice != null,
            isSmall = true,
        )
        Button(
            label = "分享檔案",
            onClick = { share.run { viewModel.share(context, artwork, title) } },
            look = Look.Quiet,
            isBusy = sharing.isBusy,
            hasFailed = sharing.notice != null,
            isSmall = true,
        )
    }
    ErrorText(saving.notice ?: sharing.notice)
}

@Composable
private fun Enlarged(
    artworks: List<Artwork>,
    start: Int,
    title: String,
    viewModel: ArtViewModel,
    onMove: (Int) -> Unit,
    onClose: () -> Unit,
) = Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
    val pager = rememberPagerState(start) { artworks.size }
    val scope = rememberCoroutineScope()
    var isZoomed by remember { mutableStateOf(false) }
    LaunchedEffect(pager.settledPage) {
        onMove(pager.settledPage)
        isZoomed = false
    }
    Column(Modifier.fillMaxSize().background(LocalPalette.current.ground).systemBarsPadding()) {
        Row(Modifier.fillMaxWidth().padding(start = 24.dp, end = 16.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Heading(artworks[pager.currentPage].kind.label, Modifier.weight(1f))
            IconButton(Glyph.Close, "關閉", onClose)
        }
        HorizontalPager(pager, Modifier.weight(1f), userScrollEnabled = !isZoomed, key = { artworks[it].id }) { page ->
            Stage(artworks[page], title, viewModel, isCurrent = page == pager.settledPage) { isZoomed = it }
        }
        if (artworks.size > 1) Steps(pager.currentPage, artworks.size) { scope.launch { pager.animateScrollToPage(it) } }
    }
}

@Composable
private fun Stage(artwork: Artwork, title: String, viewModel: ArtViewModel, isCurrent: Boolean, onZoom: (Boolean) -> Unit) {
    val media = rememberMedia(artwork.url, viewModel)
    val notice = media.notice
    val file = media.file
    Box(Modifier.fillMaxSize(), Alignment.Center) {
        when {
            notice != null -> LoadError(notice, media::retry)
            file == null -> DreamPulse(media.waitingText)
            artwork.kind == ArtworkKind.Comic -> ZoomImage(file, "${title}的漫畫", isCurrent, media::fail, onZoom)
            isCurrent -> FilmPlayer(file, "${title}的影片", Modifier.fillMaxSize(), startsAlone = true, onFailed = media::fail)
            else -> DreamPulse(media.waitingText)
        }
    }
}
