package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Loaded
import app.dreamer.data.MatchProfile
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.Glyph
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.Look
import app.dreamer.ui.Place
import app.dreamer.ui.Row
import app.dreamer.ui.Sheet
import app.dreamer.ui.Skeleton
import app.dreamer.ui.Text

private const val LEAVING =
    "你的配對資料、建議和還沒回應的邀請會立刻刪除。進行中的聊天會留著，直到結束。30 天內只能重新加入一次。"

@Composable
fun MatchSettings() {
    val viewModel = hiltViewModel<MatchViewModel>()
    val navigator = LocalNavigator.current
    val profile by viewModel.profile.collectAsStateWithLifecycle()
    val desk = rememberMatchDesk()
    var isOpen by rememberSaveable { mutableStateOf(false) }
    WhileStarted("profile") { viewModel.watchProfile() }

    val value = (profile as? Loaded.Ready)?.let { if (it.value == null) "未加入" else "已加入" }
    Row("夢友", glyph = Glyph.Friends, value = value) { isOpen = true }
    Sheet(isOpen, { isOpen = false }, "夢友") {
        Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(24.dp)) {
            when (val loaded = profile) {
                Loaded.Waiting -> Skeleton(Modifier.fillMaxWidth().height(44.dp))
                is Loaded.Failed -> LoadError(loaded.notice, viewModel::retry)
                is Loaded.Ready -> {
                    val joined = loaded.value
                    if (joined == null) {
                        Text("還沒加入。加入後，公開的夢會用來找和你相像的人。")
                        Button("看看夢友", {
                            isOpen = false
                            navigator.go(Place.Matching)
                        })
                    } else {
                        Text("你已加入。公開的夢會用來找和你相像的人。")
                        MatchProfileButtons(joined, viewModel, desk)
                    }
                }
            }
        }
    }
}

@Composable
internal fun MatchProfileButtons(
    profile: MatchProfile,
    viewModel: MatchViewModel,
    desk: MatchDesk,
    modifier: Modifier = Modifier,
) {
    var isLeaving by rememberSaveable { mutableStateOf(false) }
    val leaving = remember { viewModel.action() }
    Actions(modifier) {
        Button("更改條件", desk::open, look = Look.Ghost, isSmall = true)
        Button("離開夢友", { isLeaving = true }, look = Look.Quiet, isSmall = true)
    }
    Sheet(desk.isChanging, desk::close, "更改條件") { MatchForm(profile, "儲存", viewModel, desk) }
    Sheet(isLeaving, { isLeaving = false }, "離開夢友") {
        Confirm(
            text = LEAVING,
            label = "離開",
            action = leaving,
            onConfirm = {
                leaving.run {
                    viewModel.leave()
                    isLeaving = false
                }
            },
            onCancel = { isLeaving = false },
        )
    }
}
