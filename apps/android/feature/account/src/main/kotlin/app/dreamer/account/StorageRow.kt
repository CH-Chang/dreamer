package app.dreamer.account

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.DEFAULT_FOLDER
import app.dreamer.data.FolderLayout
import app.dreamer.data.Loaded
import app.dreamer.data.MediaFolder
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.LoadError
import app.dreamer.ui.Look
import app.dreamer.ui.Sheet
import app.dreamer.ui.Spinner
import app.dreamer.ui.Text
import app.dreamer.ui.openPage

@Composable
internal fun StorageRow() {
    val viewModel = hiltViewModel<StorageViewModel>()
    val storage by viewModel.storage.collectAsStateWithLifecycle()
    val loaded = storage.folders
    val current = (loaded as? Loaded.Ready)?.value?.firstOrNull()?.takeUnless(MediaFolder::isTrashed)
    SheetRow("儲存位置", Glyph.Folder, current?.name ?: "Google 雲端硬碟") {
        when {
            !storage.isGranted -> Connection(viewModel)
            loaded is Loaded.Ready -> CurrentFolder(loaded.value, viewModel)
            loaded is Loaded.Failed -> LoadError(loaded.notice, viewModel::reload)
            else -> Spinner()
        }
        StorageFacts()
    }
}

@Composable
private fun Connection(viewModel: StorageViewModel) {
    val doing = rememberDoing(viewModel)
    Text("連接 Google Drive 後，可以查看和更改存放作品的資料夾。")
    DoingButton("連接 Google Drive", doing) { doing.run(viewModel::connect) }
    ErrorText(doing.error)
}

@Composable
private fun CurrentFolder(folders: List<MediaFolder>, viewModel: StorageViewModel) {
    val context = LocalContext.current
    val newest = folders.firstOrNull()
    val current = newest?.takeUnless(MediaFolder::isTrashed)
    val arranging = rememberDoing(viewModel)
    var isRenaming by remember { mutableStateOf(false) }
    var isChanging by remember { mutableStateOf(false) }
    if (current != null) {
        Stack(0.dp) {
            Text(current.name)
            Button(
                label = "在雲端硬碟開啟",
                onClick = { context.openPage(current.link) },
                modifier = Modifier.offset(x = (-10).dp),
                look = Look.Quiet,
                glyph = Glyph.Open,
            )
        }
        LayoutChoice(current.layout, !arranging.isBusy) { layout -> arranging.run { viewModel.arrange(current.id, layout) } }
    } else Text(
        if (newest == null) "還沒有資料夾，第一次存作品時會建立「$DEFAULT_FOLDER」。"
        else "「${newest.name}」在雲端硬碟的垃圾桶裡。還原它就能繼續使用，否則下次存作品時會建立新的資料夾。",
    )
    Actions {
        if (current != null) Button("重新命名", { isRenaming = true }, look = Look.Ghost)
        Button("更換資料夾", { isChanging = true }, look = Look.Ghost)
    }
    ErrorText(arranging.error)
    Sheet(isRenaming, { isRenaming = false }, "重新命名資料夾") {
        val doing = rememberDoing(viewModel)
        FolderForm("資料夾名稱", current?.name.orEmpty(), "儲存", doing) { name ->
            viewModel.rename(current!!.id, name)
            isRenaming = false
        }
    }
    Sheet(isChanging, { isChanging = false }, "更換資料夾") {
        ChangeForm(folders, viewModel) { isChanging = false }
    }
}

@Composable
private fun ChangeForm(folders: List<MediaFolder>, viewModel: StorageViewModel, onDone: () -> Unit) = Stack(16.dp) {
    val doing = rememberDoing(viewModel)
    Dim("新的作品會存到這裡。舊作品留在原本的資料夾，照樣看得到。")
    for (folder in folders.drop(1).filterNot(MediaFolder::isTrashed)) Button(
        label = folder.name,
        onClick = {
            doing.run {
                viewModel.switchTo(folder.id)
                onDone()
            }
        },
        modifier = Modifier.fillMaxWidth(),
        look = Look.Ghost,
        isEnabled = !doing.isBusy,
    )
    FolderForm("新資料夾的名稱", "", "建立並使用", doing) { name ->
        viewModel.startNew(name, folders.firstOrNull()?.layout ?: FolderLayout.Together)
        onDone()
    }
}
