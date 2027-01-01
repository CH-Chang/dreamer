package app.dreamer.messages

import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.LAST_STAGE
import app.dreamer.data.MatchChat
import app.dreamer.ui.Avatar
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.IconButton
import app.dreamer.ui.LoadError
import app.dreamer.ui.Look

private const val BACK = "回到夢友"

@Composable
internal fun MatchChatView(code: String, visit: Int, onBack: () -> Unit, onLeave: () -> Unit) = VoiceHost {
    val viewModel = hiltViewModel<MatchChatViewModel, MatchChatViewModel.Factory>(key = "$visit $code") { it.create(code) }
    val talk = viewModel.model.talk
    val chat by talk.meeting.collectAsStateWithLifecycle()
    val problem by talk.notice.collectAsStateWithLifecycle()
    WhileStarted(talk) { talk.watch() }

    val current = chat
    val handle = current?.handle
    when {
        current == null -> TalkFrame(BACK, onBack) {
            val notice = problem
            if (notice != null) LoadError(notice, viewModel::retry) else TalkSkeleton()
        }
        handle != null -> TalkFrame(BACK, onBack) { Reveal(current, handle, viewModel) }
        else -> AnonymousChat(current, viewModel, onBack, onLeave)
    }
}

@Composable
private fun AnonymousChat(chat: MatchChat, viewModel: MatchChatViewModel, onBack: () -> Unit, onLeave: () -> Unit) {
    val model = viewModel.model
    val stranger = chat.stranger
    val steps = remember { MatchSteps() }
    val drop = rememberFileDrop(model.composer)
    val focus = remember { FocusRequester() }
    var notice by remember { mutableStateOf<String?>(null) }
    val messages by model.talk.messages.state.collectAsStateWithLifecycle()

    TalkFrame(BACK, onBack, head = {
        Avatar("", stranger.seed, 36.dp)
        Column(Modifier.weight(1f)) {
            Heading(stranger.alias)
            Facts(stranger)
        }
        IconButton(Glyph.More, "聊天選項", { steps.step = MatchStep.Chat })
    }) {
        StarStrip(chat) { steps.step = MatchStep.Stars }
        MessageList(model, Modifier.weight(1f)) {
            notice = null
            steps.choose(it)
        }
        TalkFoot(notice) {
            if (!chat.isOpen) Dim("這段聊天已經結束。") else {
                if (chat.closesAt != null) Dim("太久沒有說話，聊天快要結束了。傳一則訊息就能繼續。")
                if (chat.stage == LAST_STAGE) RevealRequest(chat, viewModel)
                TopicHints(stranger.omens, isFirst = messages.items.isEmpty()) {
                    model.composer.write(it)
                    focus.requestFocus()
                }
                ComposerBar(model.composer, drop.area, focus)
            }
        }
    }
    MatchDialog(chat, steps, viewModel, onLeave) { notice = it }
}

@Composable
private fun RevealRequest(chat: MatchChat, viewModel: MatchChatViewModel) = Framed {
    val action = remember { viewModel.action() }
    val progress by action.state.collectAsStateWithLifecycle()
    val lead = if (chat.otherWantsReveal) "對方想認出你。" else ""
    Dim(
        if (chat.wantsReveal) "已告訴對方。對方也按下後，你們就會看到彼此的名字和個人頁。"
        else "${lead}兩人都按下後，才會看到彼此的名字和個人頁。",
    )
    Button(
        label = if (chat.wantsReveal) "收回" else "認出彼此",
        onClick = { viewModel.reveal(!chat.wantsReveal, action) },
        look = if (chat.wantsReveal) Look.Ghost else Look.Primary,
        isBusy = progress.isBusy,
        hasFailed = progress.notice != null,
        isSmall = true,
    )
    ErrorText(progress.notice)
}
