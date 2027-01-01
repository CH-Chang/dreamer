package app.dreamer.social

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Relation
import app.dreamer.data.RelationAct
import app.dreamer.ui.Button
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Feel
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Look
import app.dreamer.ui.MessageBox
import app.dreamer.ui.bouncing
import app.dreamer.ui.rememberFeel

private enum class Asking { SignIn, Unfollow }

private val stranger = Relation(follows = false, followedBy = false, blocked = false)

internal fun labelOf(relation: Relation) = when {
    relation.blocked -> "解除封鎖"
    relation.follows -> if (relation.followedBy) "好友" else "已關注"
    else -> if (relation.followedBy) "回關" else "關注"
}

@Composable
fun RelationButton(
    handle: String,
    relation: Relation?,
    modifier: Modifier = Modifier,
    isSmall: Boolean = false,
    name: String = "@$handle",
) {
    val viewModel = hiltViewModel<SocialViewModel>()
    val changed by remember(handle) { viewModel.relation(handle) }.collectAsStateWithLifecycle(null)
    val action = remember(handle) { viewModel.action() }
    val progress by action.state.collectAsStateWithLifecycle()
    val isSignedIn = LocalUser.current != null
    val current = changed ?: relation ?: stranger
    val label = labelOf(current)
    var asking by remember(handle) { mutableStateOf<Asking?>(null) }
    val feel = rememberFeel()
    val run = { act: RelationAct -> action.run { viewModel.relate(handle, current, act) } }

    Column(modifier, horizontalAlignment = Alignment.End) {
        Button(
            label = label,
            onClick = {
                when {
                    !isSignedIn -> asking = Asking.SignIn
                    current.blocked -> run(RelationAct.Unblock)
                    current.follows -> asking = Asking.Unfollow
                    else -> {
                        feel(Feel.On)
                        run(RelationAct.Follow)
                    }
                }
            },
            modifier = Modifier.bouncing(current.follows).widthIn(min = 88.dp).semantics { contentDescription = "$label $name" },
            look = if (current.blocked || current.follows) Look.Ghost else Look.Primary,
            isSmall = isSmall,
        )
        ErrorText(progress.notice)
    }
    MessageBox(
        isOpen = asking == Asking.Unfollow,
        title = "取消關注 $name？",
        message = if (current.followedBy) "你們就不再是好友。對方不會收到通知。" else "對方不會收到通知。",
        confirm = "取消關注",
        cancel = "繼續關注",
        onConfirm = {
            asking = null
            run(RelationAct.Unfollow)
        },
        onCancel = { asking = null },
    )
    SignInPrompt(asking == Asking.SignIn, "登入後關注 $name") { asking = null }
}
