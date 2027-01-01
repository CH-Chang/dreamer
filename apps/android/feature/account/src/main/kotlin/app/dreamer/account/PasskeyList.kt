package app.dreamer.account

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.KeyboardActionHandler
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import app.dreamer.data.Passkey
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.Look
import app.dreamer.ui.RowFrame
import app.dreamer.ui.Rows
import app.dreamer.ui.SheetFor
import app.dreamer.ui.Text
import app.dreamer.ui.localDate

private const val MAX_NAME = 40

@Composable
internal fun PasskeyList(passkeys: List<Passkey>, endsTwoStep: Boolean, viewModel: SecurityViewModel) {
    var renamed by remember { mutableStateOf<Passkey?>(null) }
    var removed by remember { mutableStateOf<Passkey?>(null) }
    Rows {
        for (passkey in passkeys) RowFrame(null) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(passkey.name)
                    Dim(
                        if (passkey.usedAt.isEmpty()) "新增於 ${localDate(passkey.createdAt)}"
                        else "上次使用 ${localDate(passkey.usedAt)}",
                    )
                }
                IconButton(Glyph.Edit, "重新命名 ${passkey.name}", { renamed = passkey })
                IconButton(Glyph.Trash, "移除 ${passkey.name}", { removed = passkey })
            }
        }
    }
    SheetFor(renamed, { renamed = null }, { "重新命名" }) { RenameForm(it, viewModel) { renamed = null } }
    SheetFor(removed, { removed = null }, { "移除通行密鑰" }) { passkey ->
        val text = if (endsTwoStep) LAST_METHOD
        else "「${passkey.name}」不能再用來登入。存在裝置裡的那一份，請到裝置的密碼管理員刪除。"
        Confirm(viewModel, text, "移除", { removed = null }) { viewModel.removePasskey(passkey.id) }
    }
}

@Composable
private fun RenameForm(passkey: Passkey, viewModel: SecurityViewModel, onClose: () -> Unit) = Stack {
    val name = rememberTextFieldState(passkey.name)
    val doing = rememberDoing(viewModel)
    val save: () -> Unit = {
        val typed = name.text.trim().toString()
        if (typed.isNotEmpty()) doing.run {
            viewModel.renamePasskey(passkey.id, typed)
            onClose()
        }
    }
    Field(name, label = "名稱", max = MAX_NAME, showsCount = false, onSubmit = KeyboardActionHandler { save() })
    ErrorText(doing.error)
    Actions {
        Button("取消", onClose, look = Look.Quiet)
        DoingButton("儲存", doing, isEnabled = name.text.isNotBlank(), onClick = save)
    }
}
