package app.dreamer.account

import androidx.compose.foundation.text.input.KeyboardActionHandler
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import app.dreamer.data.FolderLayout
import app.dreamer.ui.Actions
import app.dreamer.ui.Choice
import app.dreamer.ui.ChoiceGroup
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.LocalCapabilities

private const val MAX_NAME = 100

private val layouts = listOf(
    Choice(FolderLayout.Together, "放在一起", "漫畫和影片直接放在這個資料夾。"),
    Choice(FolderLayout.Split, "分開放", "放進「漫畫」和「影片」兩個子資料夾。"),
)

private val facts = listOf(
    "檔案在你自己的 Google 雲端硬碟，使用你的空間。",
    "你可以在雲端硬碟替資料夾改名，或移到任何資料夾裡，夢貘都找得到。",
    "刪除檔案後，作品會顯示為遺失，夢的文字會留著。",
    "把夢設為私人，不會改變雲端硬碟的共用設定。資料夾放進共用資料夾後，那些人就看得到裡面的檔案。",
)
private val serverFacts = listOf(
    "每個檔案會分享給夢貘的服務帳號讀取，作品才能在夢貘裡顯示。",
    "公開的夢如果作品都遺失了，會自動改為私人。",
    "私訊傳出的檔案放在「私訊」子資料夾，刪除後雙方都會看到檔案已遺失。",
)

@Composable
internal fun StorageFacts() = Bullets(if (LocalCapabilities.current.isServer) facts + serverFacts else facts)

@Composable
internal fun LayoutChoice(value: FolderLayout, isEnabled: Boolean = true, onChange: (FolderLayout) -> Unit) =
    ChoiceGroup("漫畫和影片", value, layouts, isEnabled = isEnabled, onChange = onChange)

@Composable
internal fun FolderForm(
    label: String,
    initial: String,
    action: String,
    doing: Doing,
    actions: @Composable () -> Unit = {},
    more: @Composable () -> Unit = {},
    onSubmit: suspend (String) -> Unit,
) = Stack(20.dp) {
    val name = rememberTextFieldState(initial)
    val submit: () -> Unit = {
        val typed = name.text.trim().toString()
        if (typed.isNotEmpty()) doing.run { onSubmit(typed) }
    }
    Field(name, label = label, max = MAX_NAME, showsCount = false, onSubmit = KeyboardActionHandler { submit() })
    more()
    ErrorText(doing.error)
    Actions {
        actions()
        DoingButton(action, doing, isEnabled = name.text.isNotBlank(), onClick = submit)
    }
}
