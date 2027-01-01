package app.dreamer.account

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import app.dreamer.data.User
import app.dreamer.data.UserPatch
import app.dreamer.ui.Actions
import app.dreamer.ui.Avatar
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.LocalGuard
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Look
import app.dreamer.ui.Page
import app.dreamer.ui.PageHead
import app.dreamer.ui.UnsavedGuard

private const val MAX_BIO = 160

@Composable
fun EditProfileScreen() {
    val user = LocalUser.current ?: return
    val navigator = LocalNavigator.current
    val viewModel = hiltViewModel<EditProfileViewModel>()
    val name = rememberTextFieldState(user.name)
    val bio = rememberTextFieldState(user.bio)
    val handle = rememberHandle(user.handle, user.handle, viewModel::isHandleFree)
    val saving = rememberDoing(viewModel)
    val patch = changesOf(user, name.text.toString(), bio.text.toString(), handle.handle)
    val isDirty = patch != UserPatch()
    val guard = LocalGuard.current
    val hasHandle = LocalCapabilities.current.handles

    BackHandler(isDirty, navigator::back)
    UnsavedGuard(isDirty)
    Page {
        PageHead("編輯個人檔案", onBack = navigator::back, back = "回我的")
        AvatarPicker(user, viewModel)
        Field(name, label = "名稱")
        if (hasHandle) Stack(4.dp) {
            HandleField(handle)
            Dim("ID 每 $HANDLE_CHANGE_DAYS 天只能更改一次。更改後，舊的網址會失效。")
        }
        Field(bio, label = "自我介紹", max = MAX_BIO, lines = TextFieldLineLimits.MultiLine(3, 6))
        ErrorText(saving.error)
        Actions {
            Button("取消", navigator::back, look = Look.Quiet)
            DoingButton("儲存", saving, isEnabled = name.text.isNotBlank() && (!hasHandle || handle.isUsable)) {
                saving.run {
                    viewModel.save(patch)
                    guard.release()
                    navigator.back()
                }
            }
        }
    }
}

private val HandleState.isUsable get() = availability == Availability.Current || availability == Availability.Free

@Composable
private fun AvatarPicker(user: User, viewModel: EditProfileViewModel) = Row(
    horizontalArrangement = Arrangement.spacedBy(20.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    val upload = rememberDoing(viewModel)
    val picker = rememberLauncherForActivityResult(PickVisualMedia()) { picture ->
        if (picture != null) upload.run { viewModel.changeAvatar(user, picture) }
    }
    Avatar(user.avatarUrl, user.handle, 72.dp)
    Column {
        DoingButton("更換大頭照", upload, Modifier.offset(x = (-10).dp), Look.Quiet) {
            picker.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly))
        }
        Dim("照片會存進你的 Google 雲端硬碟。")
        ErrorText(upload.error)
    }
}
