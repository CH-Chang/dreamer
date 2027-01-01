package app.dreamer.messages

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.layout.layout
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.MessageBox
import app.dreamer.engraving.Blank
import app.dreamer.ui.Button
import app.dreamer.ui.LazyPage
import app.dreamer.ui.LocalIsWide
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Place
import app.dreamer.ui.Side
import app.dreamer.ui.Text
import kotlin.math.roundToInt

private const val LIST_SHARE = 0.28f
internal val acrossPage = Modifier.padding(horizontal = Side)

@Composable
fun InboxScreen() = MailScreen(MailTab.Open)

@Composable
fun MatchingScreen() = MailScreen(MailTab.Matches)

@Composable
fun ConversationScreen(handle: String) = MailScreen(MailTab.Open, handle)

@Composable
fun MatchChatScreen(code: String) = MailScreen(MailTab.Matches, code)

@Composable
private fun MailScreen(first: MailTab, opened: String? = null) {
    val navigator = LocalNavigator.current
    val isWide = LocalIsWide.current
    var tab by rememberSaveable { mutableStateOf(first) }
    var chats by rememberSaveable { mutableStateOf(listOfNotNull(opened)) }
    var visit by rememberSaveable { mutableIntStateOf(0) }
    val desk = rememberMatchDesk()
    val active = chats.lastOrNull()
    val canStepBack = chats.size > listOfNotNull(opened).size
    val stepBack: () -> Unit = { chats = chats.dropLast(1) }
    val open: (String) -> Unit = { chat ->
        when {
            !isWide -> navigator.go(if (tab == MailTab.Matches) Place.MatchChat(chat) else Place.Conversation(chat))
            chat != active -> chats += chat
            else -> Unit
        }
    }
    val leave: () -> Unit = {
        if (isWide || canStepBack) {
            visit++
            chats = emptyList()
        } else navigator.back()
    }
    BackHandler(canStepBack, stepBack)

    val list = @Composable {
        MailList(tab, active, desk, open) { next ->
            if (next == MailTab.Matches || tab == MailTab.Matches) chats = emptyList()
            tab = next
        }
    }
    val chat = @Composable { id: String ->
        key(id) {
            val back: () -> Unit = if (canStepBack) stepBack else navigator::back
            if (tab == MailTab.Matches) MatchChatView(id, visit, if (isWide) leave else back, leave)
            else ConversationView(id, visit, if (isWide) null else back, leave)
        }
    }
    when {
        isWide -> Panes(list) {
            when {
                active != null -> chat(active)
                tab == MailTab.Matches -> MatchDayPane(desk, open)
                else -> Text("選一個對話", color = LocalPalette.current.faint)
            }
        }
        active != null -> chat(active)
        else -> list()
    }
}

@Composable
private fun Panes(list: @Composable () -> Unit, pane: @Composable () -> Unit) = Row(Modifier.fillMaxSize()) {
    val line = LocalPalette.current.line
    Box(
        Modifier.listWidth().fillMaxHeight().drawBehind {
            drawRect(line, Offset(size.width - 1.dp.toPx(), 0f), Size(1.dp.toPx(), size.height))
        },
    ) { list() }
    Box(Modifier.weight(1f).fillMaxHeight(), Alignment.Center) { pane() }
}

private fun Modifier.listWidth() = layout { measurable, constraints ->
    val width = (constraints.maxWidth * LIST_SHARE).roundToInt().coerceIn(256.dp.roundToPx(), 400.dp.roundToPx())
    val list = measurable.measure(constraints.copy(minWidth = width, maxWidth = width))
    layout(width, list.height) { list.place(0, 0) }
}

@Composable
private fun MailList(tab: MailTab, active: String?, desk: MatchDesk, onOpen: (String) -> Unit, onTab: (MailTab) -> Unit) {
    val viewModel = hiltViewModel<MailViewModel>()
    val unread by viewModel.unread.collectAsStateWithLifecycle()
    val head: LazyListScope.() -> Unit = {
        item("#tabs") { MailTabs(tab, unread, acrossPage.padding(top = 6.dp, bottom = 16.dp), onTab) }
    }
    when (tab) {
        MailTab.Open -> BoxPage(MessageBox.Open, active, viewModel, head, onOpen) { onTab(MailTab.Matches) }
        MailTab.Requests -> BoxPage(MessageBox.Requests, active, viewModel, head, onOpen) {}
        MailTab.Matches -> MatchingPage(active, desk, head, onOpen)
    }
}

@Composable
private fun BoxPage(
    box: MessageBox,
    active: String?,
    viewModel: MailViewModel,
    head: LazyListScope.() -> Unit,
    onOpen: (String) -> Unit,
    onMatching: () -> Unit,
) {
    val list = viewModel.list(box)
    val listed by list.state.collectAsStateWithLifecycle()
    val isUnmatched by viewModel.isUnmatched.collectAsStateWithLifecycle(false)
    WhileStarted(box) { viewModel.watch(box) }
    if (box == MessageBox.Open) WhileStarted("profile") { viewModel.watchProfile() }

    LazyPage(onRefresh = { list.refresh() }) {
        head()
        if (box == MessageBox.Open && isUnmatched) item("#matching") {
            MatchingCard(Modifier.animateItem().then(acrossPage), onMatching)
        }
        listedItems(listed, list, "更早的對話", empty = { NoConversations(box) }) { conversation ->
            val handle = conversation.person.handle
            ConversationRow(conversation, Modifier.animateItem().then(acrossPage), handle == active) { onOpen(handle) }
        }
    }
}

@Composable
private fun NoConversations(box: MessageBox) = Column(acrossPage.padding(vertical = 24.dp), Arrangement.spacedBy(16.dp)) {
    val navigator = LocalNavigator.current
    val dim = LocalPalette.current.dim
    if (box == MessageBox.Requests) Text("沒有訊息請求", color = dim) else {
        Blank(Modifier.offset(x = (-14).dp))
        Text("還沒有對話。到對方的頁面按「傳訊息」，就能開始說話。", color = dim)
        Button("到探索看看", { navigator.go(Place.Explore) }, look = Look.Ghost)
    }
}
