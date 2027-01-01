package app.dreamer.account

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import app.dreamer.data.AppInterface
import app.dreamer.engraving.Picture
import app.dreamer.ui.Button
import app.dreamer.ui.Choice
import app.dreamer.ui.Page
import app.dreamer.ui.PageHead
import app.dreamer.ui.Row
import app.dreamer.ui.Rows
import app.dreamer.ui.Tick

private val interfaces = listOf(
    Choice(AppInterface.Native, "原生版", "專為 Android 重寫，開啟和操作更快。"),
    Choice(AppInterface.Web, "網頁版", "和瀏覽器相同的介面。"),
)

@Composable
fun InterfaceChooser(onChoose: (AppInterface) -> Unit) = Page(Picture.Sky()) {
    var choice by rememberSaveable { mutableStateOf(AppInterface.Native) }
    PageHead("想用哪個介面？", note = "之後可以在設定裡切換。")
    Rows {
        for ((value, label, hint) in interfaces) {
            Row(label, hint = hint, end = { Tick(value == choice, isRound = true) }) { choice = value }
        }
    }
    Button("繼續", { onChoose(choice) }, Modifier.fillMaxWidth())
}
