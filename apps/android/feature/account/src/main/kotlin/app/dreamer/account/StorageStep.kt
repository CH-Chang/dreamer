package app.dreamer.account

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.DEFAULT_FOLDER
import app.dreamer.data.FolderLayout
import app.dreamer.data.Loaded
import app.dreamer.ui.Button
import app.dreamer.ui.Look
import app.dreamer.ui.Sheet
import app.dreamer.ui.Text

@Composable
internal fun StorageStep() {
    val viewModel = hiltViewModel<StorageViewModel>()
    val storage by viewModel.storage.collectAsStateWithLifecycle()
    val isAnswered by viewModel.isAnswered.collectAsStateWithLifecycle()
    val folders = (storage.folders as? Loaded.Ready)?.value
    val name = folders?.firstOrNull()?.name ?: DEFAULT_FOLDER
    val skip = { viewModel.skip(name) }
    Sheet(!isAnswered && folders?.isUnanswered == true, skip, "作品存在哪裡") {
        var layout by remember { mutableStateOf(FolderLayout.Together) }
        val doing = rememberDoing(viewModel)
        Stack(20.dp) {
            Text("漫畫、影片和大頭照會存進這個資料夾，之後可以在設定裡更改。")
            FolderForm(
                label = "資料夾名稱",
                initial = name,
                action = "儲存",
                doing = doing,
                actions = { Button("使用預設", skip, look = Look.Quiet, isEnabled = !doing.isBusy) },
                more = {
                    LayoutChoice(layout) { layout = it }
                    StorageFacts()
                },
            ) { chosen -> viewModel.answer(chosen, layout) }
        }
    }
    val replacement by viewModel.replacedBy.collectAsStateWithLifecycle()
    Notice(replacement?.let { "找不到原本的資料夾，已建立新的「$it」" }, viewModel::forgetReplacement)
}
