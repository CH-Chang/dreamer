package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Conversation
import app.dreamer.data.ConversationState
import app.dreamer.ui.Avatar
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.IconButton
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.Look
import app.dreamer.ui.Place
import app.dreamer.ui.Rule
import app.dreamer.ui.ink

private const val BACK = "回到訊息"

@Composable
internal fun ConversationView(handle: String, visit: Int, onBack: (() -> Unit)?, onLeave: () -> Unit) = VoiceHost {
    val viewModel = hiltViewModel<ConversationViewModel, ConversationViewModel.Factory>(key = "$visit $handle") { it.create(handle) }
    val talk = viewModel.model.talk
    val conversation by talk.meeting.collectAsStateWithLifecycle()
    val problem by talk.notice.collectAsStateWithLifecycle()
    WhileStarted(talk) { talk.watch() }

    val current = conversation
    if (current != null) OpenConversation(current, viewModel, onBack, onLeave)
    else TalkFrame(BACK, onBack) {
        val notice = problem
        if (notice != null) LoadError(notice, viewModel::retry) else TalkSkeleton()
    }
}

@Composable
private fun OpenConversation(conversation: Conversation, viewModel: ConversationViewModel, onBack: (() -> Unit)?, onLeave: () -> Unit) {
    val navigator = LocalNavigator.current
    val model = viewModel.model
    val person = conversation.person
    val state = conversation.state
    val files = hiltViewModel<AttachmentViewModel>()
    val steps = remember { ConversationSteps() }
    val drop = rememberFileDrop(model.composer)
    var notice by remember { mutableStateOf<String?>(null) }
    SideEffect { model.composer.canAttach = conversation.canAttach }

    Box {
        TalkFrame(BACK, onBack, drop.area, head = {
            Avatar(person.avatarUrl, person.handle, 36.dp)
            val link = if (!person.hasPage) Modifier else Modifier
                .ink { navigator.go(Place.Person(person.handle)) }
                .heightIn(min = 44.dp)
                .wrapContentHeight()
            Heading(person.name, Modifier.weight(1f).then(link))
            IconButton(Glyph.More, "對話選項", { steps.step = Step.Person })
        }) {
            MessageList(model, Modifier.weight(1f), files) {
                notice = null
                steps.choose(it)
            }
            TalkFoot(notice) {
                when (state) {
                    ConversationState.Request -> RequestBanner(conversation, viewModel, steps, onLeave)
                    ConversationState.New ->
                        if (!person.isFriend) Dim("你們還不是好友，可以先傳一則文字訊息，對方接受後才能繼續。")
                    ConversationState.Requested -> Dim("對方接受後才能繼續傳訊息。")
                    ConversationState.Closed -> Dim(if (person.blocked) "你已封鎖對方。" else "無法再傳訊息給對方。")
                    ConversationState.Open -> Unit
                }
                if (state != ConversationState.Requested && state != ConversationState.Closed) ComposerBar(model.composer)
            }
        }
        DropHint(drop)
    }
    ConversationDialog(person, steps, viewModel, onLeave) { notice = it }
}

@Composable
private fun RequestBanner(conversation: Conversation, viewModel: ConversationViewModel, steps: ConversationSteps, onLeave: () -> Unit) {
    val person = conversation.person
    val changing by viewModel.accepting.state.collectAsStateWithLifecycle()
    val leaving by viewModel.declining.state.collectAsStateWithLifecycle()
    val isBusy = changing.isBusy || leaving.isBusy
    Framed {
        Dim("${person.name} 想和你說話。接受或回覆後，你們就能互相傳訊息。拒絕時對方不會知道。")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                label = "接受",
                onClick = viewModel::accept,
                isBusy = changing.isBusy,
                isEnabled = !isBusy,
                hasFailed = changing.notice != null,
                isSmall = true,
            )
            Button(
                label = "拒絕",
                onClick = { viewModel.decline(onLeave) },
                look = Look.Ghost,
                isBusy = leaving.isBusy,
                isEnabled = !isBusy,
                hasFailed = leaving.notice != null,
                isSmall = true,
            )
            Button("封鎖", { steps.block(person.person) }, look = Look.Quiet, isSmall = true)
            Button("檢舉", { steps.report("user", person.handle) }, look = Look.Quiet, isSmall = true)
        }
        ErrorText(changing.notice ?: leaving.notice)
    }
}

@Composable
internal fun Framed(content: @Composable () -> Unit) = Column {
    Rule()
    Column(Modifier.padding(vertical = 12.dp), Arrangement.spacedBy(10.dp)) { content() }
    Rule()
}
