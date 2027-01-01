package app.dreamer.messages

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import app.dreamer.data.Message
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.Look
import app.dreamer.ui.arriving
import app.dreamer.ui.falling
import app.dreamer.ui.relativeDay
import app.dreamer.ui.rising
import app.dreamer.ui.softSlide
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch

private val nearBottom = 80.dp

private val fromMe = TransformOrigin(1f, 1f)
private val fromThem = TransformOrigin(0f, 1f)

@Composable
internal fun MessageList(
    model: TalkModel<*>,
    modifier: Modifier = Modifier,
    files: AttachmentViewModel? = null,
    onOptions: (Message) -> Unit,
) {
    val talk = model.talk
    val thread by talk.messages.state.collectAsStateWithLifecycle()
    val meeting by talk.meeting.collectAsStateWithLifecycle()
    val outbox by model.outbox.items.collectAsStateWithLifecycle()
    val entries = remember(thread.items, outbox, talk) { entriesOf(thread.items, outbox, talk.key) }
    val arrivals = remember(talk) { Arrivals() }
    remember(entries, arrivals) { arrivals.note(entries.map(Entry::key)) }
    val list = rememberLazyListState()
    val reach = with(LocalDensity.current) { nearBottom.roundToPx() }
    val scroll = remember(list) { ThreadScroll(list, reach) }
    val scope = rememberCoroutineScope()
    val first = entries.firstOrNull()
    val isMine = first is Entry.Leaving || (first as? Entry.Said)?.message?.isMine == true
    SideEffect { scroll.follow(first?.key, isMine) }

    val lifecycle = LocalLifecycleOwner.current
    LaunchedEffect(talk, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            combine(snapshotFlow { scroll.isAtBottom }, talk.messages.state, talk.meeting) { isAtBottom, _, _ -> isAtBottom }
                .filter { it }
                .collect {
                    scroll.hasNews = false
                    talk.markRead()
                }
        }
    }
    LaunchedEffect(talk, thread.cursor) {
        if (thread.cursor != null) snapshotFlow { scroll.isNearTop }.filter { it }.collect { talk.messages.extend() }
    }

    Box(modifier.fillMaxWidth()) {
        LazyColumn(
            modifier = Modifier.align(Alignment.TopCenter).widthIn(max = 896.dp).fillMaxSize().semantics { contentDescription = "對話內容" },
            state = list,
            contentPadding = PaddingValues(16.dp),
            reverseLayout = true,
            verticalArrangement = Arrangement.spacedBy(10.dp, Alignment.Bottom),
        ) {
            items(entries, Entry::key, { it::class }) { entry ->
                val isMine = entry is Entry.Leaving || (entry as? Entry.Said)?.message?.isMine == true
                val place = Modifier.animateItem(placementSpec = softSlide).arriving(if (isMine) fromMe else fromThem) { arrivals.take(entry.key) }
                when (entry) {
                    is Entry.Said -> SaidItem(entry.message, entry.message.id == meeting?.readUpTo, talk, files, place) {
                        onOptions(entry.message)
                    }
                    is Entry.Leaving -> LeavingItem(entry.outgoing, model, files, place)
                    is Entry.Day -> Dim(
                        relativeDay(entry.date),
                        place.fillMaxWidth().padding(top = 12.dp, bottom = 4.dp),
                        TextAlign.Center,
                    )
                }
            }
            if (thread.cursor != null) item("older") {
                Box(Modifier.fillMaxWidth(), Alignment.Center) {
                    Button(
                        label = "更早的訊息",
                        onClick = { scope.launch { talk.messages.extend() } },
                        look = Look.Quiet,
                        isBusy = thread.isExtending,
                        hasFailed = true,
                        isSmall = true,
                    )
                }
            }
        }
        AnimatedVisibility(
            visible = scroll.hasNews,
            modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 12.dp),
            enter = rising(),
            exit = falling(),
        ) {
            Button("新訊息", { scope.launch { list.animateScrollToItem(0) } }, glyph = Glyph.Down, isSmall = true)
        }
    }
}
