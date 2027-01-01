package app.dreamer.dream

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.ArtworkKind
import app.dreamer.data.Dream
import app.dreamer.data.Loaded
import app.dreamer.engraving.Blank
import app.dreamer.engraving.Picture
import app.dreamer.engraving.coverOf
import app.dreamer.ui.BackButton
import app.dreamer.ui.Button
import app.dreamer.ui.Heading
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Page
import app.dreamer.ui.Place
import app.dreamer.ui.Side
import app.dreamer.ui.Skeleton
import app.dreamer.ui.Text
import app.dreamer.ui.Type

private const val MISSING = "找不到此夢境"

internal val Dream.engraving get() = coverOf(title, description, id)

@Composable
fun DreamScreen(id: String) {
    val viewModel = hiltViewModel<DreamViewModel, DreamViewModel.Factory>(key = id) { it.create(id) }
    val loaded by viewModel.page.collectAsStateWithLifecycle()
    var isEditing by rememberSaveable { mutableStateOf(false) }
    var kept by remember { mutableStateOf<DreamPage?>(null) }
    SideEffect { (loaded as? Loaded.Ready)?.let { kept = it.value } }
    val edited = kept
    when (val page = if (isEditing && edited != null && loaded !is Loaded.Ready) Loaded.Ready(edited) else loaded) {
        Loaded.Waiting -> DreamWaiting()
        is Loaded.Failed -> if (page.notice == MISSING) DreamMissing() else {
            Box(Modifier.fillMaxSize().padding(horizontal = Side), Alignment.Center) { LoadError(page.notice, viewModel::retry) }
        }
        is Loaded.Ready -> DreamContent(page.value, viewModel, isEditing) { isEditing = it }
    }
}

@Composable
private fun DreamContent(page: DreamPage, viewModel: DreamViewModel, isEditing: Boolean, onEditing: (Boolean) -> Unit) {
    val dream = page.dream
    val navigator = LocalNavigator.current
    if (dream.isMine && isEditing) return DreamEditor(dream, viewModel) { onEditing(false) }
    val sameDay by viewModel.sameDay.collectAsStateWithLifecycle()

    Page(Picture.Dream(dream.engraving, dream.id)) {
        if (dream.isMine) BackButton({ navigator.go(Place.Calendar) }, "回到日曆")
        DreamHead(dream)
        DreamTale(dream, page.categories)
        if (dream.isMine || page.artNotice != null || page.art.finished.isNotEmpty()) {
            ArtSection(dream, page.art, page.artNotice, viewModel::retry)
        }
        DreamActions(
            dream = dream,
            comic = page.art.finished.firstOrNull { it.kind == ArtworkKind.Comic }?.url,
            viewModel = viewModel,
            onEdit = { onEditing(true) },
        )
        if (LocalCapabilities.current.comments) Section("留言") { Comments(dream) }
        if (sameDay.isNotEmpty()) SameDay(sameDay)
    }
}

@Composable
internal fun Section(title: String, content: @Composable () -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    Heading(title)
    content()
}

@Composable
private fun DreamWaiting() = Page {
    Skeleton(Modifier.fillMaxWidth().height(240.dp))
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Skeleton(Modifier.fillMaxWidth(0.7f).height(40.dp))
        Skeleton(Modifier.fillMaxWidth(0.5f).height(16.dp))
    }
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        for (share in listOf(1f, 0.95f, 1f, 0.6f)) Skeleton(Modifier.fillMaxWidth(share).height(16.dp))
    }
}

@Composable
private fun DreamMissing() = Column(
    modifier = Modifier.fillMaxSize().statusBarsPadding().padding(Side),
    verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    val navigator = LocalNavigator.current
    Blank()
    Heading("找不到這個夢境", style = Type.title)
    val hasOthers = LocalCapabilities.current.community
    Text(if (hasOthers) "它可能已被刪除，或是主人把它留給了自己。" else "它可能已被刪除。", color = LocalPalette.current.dim, align = TextAlign.Center)
    if (hasOthers) Button("看看別人的夢", { navigator.go(Place.Explore) }, look = Look.Ghost)
    else Button("回到日曆", { navigator.go(Place.Calendar) }, look = Look.Ghost)
}
