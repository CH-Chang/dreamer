package app.dreamer.dream

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import app.dreamer.data.ArtworkProgress
import app.dreamer.data.Dream
import app.dreamer.data.DreamArt
import app.dreamer.engraving.Cover
import app.dreamer.engraving.LocalCalm
import app.dreamer.ui.Dim
import app.dreamer.ui.LoadError

private val veil = arrayOf(0.4f to Color.Black, 0.5f to Color.Black.copy(alpha = 0.25f), 0.6f to Color.Black)

@Composable
internal fun ArtSection(dream: Dream, art: DreamArt, notice: String?, onRetry: () -> Unit) {
    val viewModel = hiltViewModel<ArtViewModel>()
    val waiting = art.unfinished.map(ArtworkProgress::artwork)
    LaunchedEffect(waiting) { if (dream.isMine) viewModel.resume(waiting) }
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        if (art.finished.isNotEmpty()) ArtViewer(art.finished, dream.title, viewModel)
        if (notice != null) LoadError(notice, onRetry)
        if (art.isBusy) Cover(dream.engraving, dream.id, Modifier.fillMaxWidth().aspectRatio(4f / 3).engraving())
        if (!dream.isMine) return@Column
        if (art.lost.isNotEmpty()) LostArtworks(art.lost, dream, viewModel)
        if (art.unfinished.isNotEmpty()) UnfinishedArtworks(art.unfinished, dream, viewModel)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            GenerateButton(dream, viewModel)
            if (notice == null && art.isEmpty) Dim("把這個夢畫成漫畫，或拍成短片。", Modifier.fillMaxWidth(), TextAlign.Center)
        }
    }
}

@Composable
private fun Modifier.engraving(): Modifier {
    if (LocalCalm.current) return this
    val pass = rememberInfiniteTransition(label = "engraving")
        .animateFloat(0f, 1f, infiniteRepeatable(tween(4_000, easing = LinearEasing)), label = "pass")
    return graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
        drawContent()
        val reach = size.width * 3
        val from = -size.width * 2 * (1 - pass.value)
        val brush = Brush.linearGradient(*veil, start = Offset(from, 0f), end = Offset(from + reach, size.height))
        drawRect(brush, blendMode = BlendMode.DstIn)
    }
}
