package app.dreamer.dream

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Comment
import app.dreamer.data.CommentThread
import app.dreamer.data.Dream
import app.dreamer.data.Loaded
import app.dreamer.data.threaded
import app.dreamer.social.PersonSheet
import app.dreamer.ui.Button
import app.dreamer.ui.LoadedContent
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Look
import app.dreamer.ui.MessageBox
import app.dreamer.ui.Rows
import app.dreamer.ui.Rule
import app.dreamer.ui.Sheet
import app.dreamer.ui.Skeleton
import app.dreamer.ui.Text

private class CommentActs(val onReply: (Comment) -> Unit, val onDelete: (Comment) -> Unit, val onMore: (Comment) -> Unit)

@Composable
private fun commentsOf(dreamId: String) =
    hiltViewModel<CommentsViewModel, CommentsViewModel.Factory>(key = "comments $dreamId") { it.create(dreamId) }

@Composable
fun CommentsSheet(dreamId: String?, onClose: () -> Unit) {
    var shown by remember { mutableStateOf(dreamId) }
    if (dreamId != null) shown = dreamId
    Sheet(dreamId != null, onClose, "留言") {
        val viewModel = commentsOf(shown ?: return@Sheet)
        val dream by viewModel.dream.collectAsStateWithLifecycle()
        LoadedContent(dream, viewModel::retryDream, { CommentsWaiting() }) { Comments(it) }
    }
}

@Composable
internal fun Comments(dream: Dream) = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    val viewModel = commentsOf(dream.id)
    val navigator = LocalNavigator.current
    val isSignedIn = LocalUser.current != null
    val loaded by viewModel.list.collectAsStateWithLifecycle()
    val comments = (loaded as? Loaded.Ready)?.value.orEmpty()
    val participants = remember(dream.author, comments) { participantsOf(dream.author, comments) }
    val deletion = remember(dream.id) { viewModel.action() }
    val deleting by deletion.state.collectAsStateWithLifecycle()
    var replyTo by rememberSaveable(dream.id) { mutableStateOf<String?>(null) }
    var doomed by remember { mutableStateOf<Comment?>(null) }
    var chosen by remember { mutableStateOf<Comment?>(null) }
    var newest by remember { mutableStateOf<String?>(null) }
    val acts = remember { CommentActs({ replyTo = it.id }, { doomed = it }, { chosen = it }) }

    LoadedContent(loaded, viewModel::retry, { CommentsWaiting() }) { all ->
        val threads = remember(all) { all.threaded() }
        if (threads.isEmpty()) return@LoadedContent Text("還沒有留言", color = LocalPalette.current.dim)
        Rows {
            for (thread in threads) key(thread.root.id) {
                ThreadItem(thread, dream.isMine, newest, acts, isReplying = replyTo == thread.root.id) {
                    CommentForm("回覆", thread.root.id, participants, viewModel, isFocused = true, onCancel = { replyTo = null }) {
                        newest = viewModel.write(it, thread.root.id).id
                        replyTo = null
                    }
                }
                Rule()
            }
        }
    }
    if (isSignedIn) {
        CommentForm("留言", dream.id, participants, viewModel) { newest = viewModel.write(it, null).id }
    } else {
        Button("登入後留言", navigator::signIn, Modifier.offset(x = (-10).dp), Look.Quiet)
    }
    PersonSheet(chosen?.author, { chosen = null }, chosen?.id)
    MessageBox(
        isOpen = doomed != null,
        title = "刪除留言",
        message = "留言和底下的回覆會一起刪除。",
        confirm = "刪除",
        isBusy = deleting.isBusy,
        error = deleting.notice,
        onConfirm = {
            val id = doomed?.id
            if (id != null) deletion.run {
                viewModel.delete(id)
                doomed = null
            }
        },
        onCancel = { doomed = null },
    )
}

@Composable
private fun ThreadItem(
    thread: CommentThread,
    isOwner: Boolean,
    newest: String?,
    acts: CommentActs,
    isReplying: Boolean,
    form: @Composable () -> Unit,
) = Column(Modifier.padding(vertical = 12.dp)) {
    val isSignedIn = LocalUser.current != null
    val item = @Composable { comment: Comment, canReply: Boolean ->
        CommentItem(
            comment = comment,
            isNew = comment.id == newest,
            onReply = { acts.onReply(comment) }.takeIf { canReply && isSignedIn },
            onDelete = { acts.onDelete(comment) }.takeIf { comment.isMine || isOwner },
            onMore = { acts.onMore(comment) }.takeIf { isSignedIn && !comment.isMine },
        )
    }
    item(thread.root, thread.root.author != null)
    if (thread.replies.isEmpty() && !isReplying) return@Column
    val line = LocalPalette.current.line
    Column(
        modifier = Modifier
            .padding(top = 8.dp)
            .drawBehind { drawRect(line, size = Size(1.dp.toPx(), size.height)) }
            .padding(start = 16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        for (reply in thread.replies) key(reply.id) { item(reply, false) }
        if (isReplying) form()
    }
}

@Composable
private fun CommentsWaiting() = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    repeat(2) {
        Skeleton(Modifier.fillMaxWidth(0.4f).height(24.dp))
        Skeleton(Modifier.fillMaxWidth(0.9f).height(16.dp))
    }
}
