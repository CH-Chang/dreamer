package app.dreamer.social

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Dream
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Look
import app.dreamer.ui.Row
import app.dreamer.ui.Rows

@Composable
fun TitleChoices(dream: Dream) {
    if (dream.titleCandidates.isEmpty() && dream.title.isNotEmpty()) return
    val viewModel = hiltViewModel<SocialViewModel>()
    val action = remember(dream.id) { viewModel.action() }
    val progress by action.state.collectAsStateWithLifecycle()
    Column {
        if (dream.titleCandidates.isEmpty()) {
            Button(
                label = "請 AI 命名",
                onClick = { action.run { viewModel.name(dream) } },
                modifier = Modifier.offset(x = (-10).dp),
                look = Look.Quiet,
                isBusy = progress.isBusy,
                hasFailed = progress.notice != null,
            )
        } else {
            Dim("替這個夢取個名字")
            Rows {
                for (candidate in dream.titleCandidates) {
                    Row(candidate, isEnabled = !progress.isBusy) { action.run { viewModel.choose(dream, candidate) } }
                }
            }
        }
        ErrorText(progress.notice)
    }
}
