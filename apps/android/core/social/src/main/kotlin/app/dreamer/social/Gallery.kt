package app.dreamer.social

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Dream
import app.dreamer.data.MediaKind
import app.dreamer.data.Shelf
import app.dreamer.data.isOf
import app.dreamer.ui.Chip
import app.dreamer.ui.Dim
import app.dreamer.ui.DreamPulse
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.Place
import app.dreamer.ui.PullToRefresh

private val filters = listOf(
    null to "全部",
    MediaKind.Comic to "漫畫",
    MediaKind.Video to "影片",
    MediaKind.Text to "文字",
)

private fun List<Dream>.tiles(shelf: Shelf, kind: MediaKind?): List<Tile> {
    val shown = filter { it.isOf(kind) }
    if (!shelf.allowsAds) return shown.map { it.tile(kind) }
    return shown.weave(
        rhythm = exploreRhythm,
        adAt = adSource::explore,
        item = { it.tile(kind) },
        ad = { slot, ad -> Tile.OfAd("ad $slot", ad) },
    )
}

@Composable
fun Gallery(
    shelf: Shelf,
    empty: @Composable () -> Unit,
    header: @Composable () -> Unit = {},
    filters: @Composable () -> Unit = {},
) {
    val viewModel = hiltViewModel<GalleryViewModel, GalleryViewModel.Factory>(key = "$shelf") { it.create(shelf) }
    val listing by viewModel.listing.collectAsStateWithLifecycle()
    var kind by rememberSaveable { mutableStateOf<MediaKind?>(null) }
    val navigator = LocalNavigator.current
    val tiles = remember(listing.dreams, kind, shelf) { listing.dreams.tiles(shelf, kind) }
    val isWaiting = tiles.isEmpty() && !listing.isEnded && listing.notice == null
    LaunchedEffect(isWaiting, listing.needsMore) { if (isWaiting && listing.needsMore) viewModel.loadMore() }
    PullToRefresh({ viewModel.refresh() }) {
        TileWall(
            tiles = tiles.takeUnless { isWaiting },
            onOpen = { navigator.go(Place.Feed(it.id, shelf, kind)) },
            header = {
                Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    header()
                    KindChips(kind, filters) { kind = it }
                }
            },
            footer = {
                val notice = listing.notice
                Box(Modifier.fillMaxWidth().heightIn(min = 60.dp), Alignment.Center) {
                    when {
                        notice != null -> LoadError(notice, viewModel::loadMore)
                        listing.isLoading -> DreamPulse("墨正在浮上來")
                        listing.isEnded && tiles.isEmpty() -> empty()
                        listing.isEnded -> Dim("今晚的夢到這裡")
                    }
                }
            },
            onNearEnd = { if (listing.needsMore) viewModel.loadMore() },
        )
    }
}

@Composable
private fun KindChips(kind: MediaKind?, more: @Composable () -> Unit, onChange: (MediaKind?) -> Unit) =
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for ((value, label) in filters) Chip(label, isSelected = value == kind, onClick = { onChange(value) })
        more()
    }
