package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Loaded
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.Icon
import app.dreamer.ui.LazyPage
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalDock
import app.dreamer.ui.LocalIsWide
import app.dreamer.ui.RowFrame
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.topInset

internal const val MATCH_SEED = "夢友"

@Composable
internal fun MatchingPage(active: String?, desk: MatchDesk, head: LazyListScope.() -> Unit, onChat: (String) -> Unit) {
    val viewModel = hiltViewModel<MatchViewModel>()
    val chats by viewModel.chats.state.collectAsStateWithLifecycle()
    val isWide = LocalIsWide.current
    WhileStarted("chats") { viewModel.watchChats() }

    LazyPage(onRefresh = { viewModel.chats.refresh() }) {
        head()
        listedItems(chats, viewModel.chats, "更早的聊天", empty = {}) { chat ->
            ChatRow(chat, Modifier.animateItem().then(acrossPage), chat.code == active) { onChat(chat.code) }
        }
        if (!isWide) item("#day") { MatchDayPart(viewModel, desk, Modifier.animateItem().padding(top = 24.dp), onChat) }
    }
}

@Composable
internal fun MatchDayPane(desk: MatchDesk, onChat: (String) -> Unit) = Column(
    modifier = Modifier
        .fillMaxSize()
        .imePadding()
        .verticalScroll(rememberScrollState())
        .padding(top = topInset() + 24.dp, bottom = LocalDock.current + 48.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
) { MatchDayPart(hiltViewModel<MatchViewModel>(), desk, Modifier.widthIn(max = 1200.dp), onChat) }

@Composable
private fun MatchDayPart(viewModel: MatchViewModel, desk: MatchDesk, modifier: Modifier, onChat: (String) -> Unit) {
    val profile by viewModel.profile.collectAsStateWithLifecycle()
    WhileStarted("profile") { viewModel.watchProfile() }
    Column(modifier.fillMaxWidth(), Arrangement.spacedBy(32.dp), Alignment.CenterHorizontally) {
        when (val loaded = profile) {
            Loaded.Waiting -> Unit
            is Loaded.Failed -> LoadError(loaded.notice, viewModel::retry, acrossPage)
            is Loaded.Ready -> {
                val joined = loaded.value
                if (joined == null) MatchIntro(viewModel, desk, Modifier.widthIn(max = 656.dp).then(acrossPage)) else {
                    MatchDayView(viewModel, onChat)
                    MatchProfileButtons(joined, viewModel, desk, acrossPage.fillMaxWidth())
                }
            }
        }
    }
}

@Composable
internal fun MatchingCard(modifier: Modifier = Modifier, onClick: () -> Unit) = RowFrame(onClick, modifier) {
    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        Constellation(MATCH_SEED, 2, Modifier.width(80.dp))
        Column(Modifier.weight(1f)) {
            Text("夢友", style = Type.strong)
            Dim("從相像的夢，慢慢認識一個人")
        }
        Icon(Glyph.Next)
    }
}
