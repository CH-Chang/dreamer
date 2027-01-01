package app.dreamer.account

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.DriveProblem
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Look

private fun messageOf(problem: DriveProblem) = when (problem) {
    DriveProblem.Access -> "Google Drive 的授權已過期或被撤銷"
    DriveProblem.Missing -> "找不到試算表「夢貘日記」，它可能已被刪除"
}

@Composable
internal fun DriveNotice() {
    val viewModel = hiltViewModel<ConnectionViewModel>()
    val reported by viewModel.problem.collectAsStateWithLifecycle()
    val doing = rememberDoing(viewModel)
    val problem = reported.takeIf { LocalUser.current != null }
    NoticeBar(problem?.let { doing.error ?: messageOf(it) }) {
        DoingButton(if (problem == DriveProblem.Missing) "重新開啟日記" else "重新連接", doing, look = Look.Quiet) {
            if (problem != null) doing.run { viewModel.solve(problem) }
        }
    }
}
