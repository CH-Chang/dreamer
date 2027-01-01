package app.dreamer.account

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Look
import app.dreamer.ui.Sheet

@Composable
internal fun DriveSignIn() = Stack(12.dp) {
    val viewModel = hiltViewModel<ConnectionViewModel>()
    val entry by viewModel.entry.collectAsStateWithLifecycle()
    val doing = rememberDoing(viewModel)
    val decline = {
        if (!doing.isBusy) {
            doing.clearError()
            viewModel.decline()
        }
    }
    Dim("夢會存進你的試算表「夢貘日記」，只有你看得到。夢貘只能存取自己建立的檔案。")
    DoingButton("連接 Google Drive", doing, Modifier.fillMaxWidth()) { doing.run { viewModel.openDiary() } }
    if (!entry.asksConsent) ErrorText(doing.error)
    if (entry.isTrashed) Button(
        label = "建立新的日記",
        onClick = { doing.run { viewModel.openDiary(replacesTrashed = true) } },
        modifier = Modifier.fillMaxWidth(),
        look = Look.Ghost,
    )
    Sheet(entry.asksConsent, decline, "使用前請確認") {
        ConsentForm(doing, decline) { viewModel.openDiary(entry.replacesTrashed, acceptedTerms = true) }
    }
}
