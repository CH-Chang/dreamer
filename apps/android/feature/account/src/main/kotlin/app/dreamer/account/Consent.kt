package app.dreamer.account

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import app.dreamer.data.GoogleCredential
import app.dreamer.data.Language
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.Choice
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Look
import app.dreamer.ui.Select
import app.dreamer.ui.TickRow
import java.util.Locale

internal val languageChoices = Language.entries.map { Choice(it, it.label) }
private val simplified = Regex("^zh-(CN|SG|Hans)", RegexOption.IGNORE_CASE)

internal fun languageOf(tag: String) = when {
    simplified.containsMatchIn(tag) -> Language.China
    tag.startsWith("en", ignoreCase = true) -> Language.English
    else -> Language.Taiwan
}

@Composable
private fun ConsentTick(isAgreed: Boolean, onChange: (Boolean) -> Unit) = ReadingAside {
    TickRow(isAgreed, onChange) { Marked("我已滿 $MINIMUM_AGE 歲，並同意[服務條款]($TERMS)與[隱私權聲明]($PRIVACY)") }
}

@Composable
internal fun RegistrationForm(viewModel: SignInViewModel, credential: GoogleCredential, doing: Doing, onCancel: () -> Unit) = Stack {
    val suggested = rememberSaveable { suggestHandle() }
    val handle = rememberHandle(suggested, isFree = viewModel::isHandleFree)
    var language by rememberSaveable { mutableStateOf(languageOf(Locale.getDefault().toLanguageTag())) }
    var isAgreed by rememberSaveable { mutableStateOf(false) }
    Soft("夢貘會保存你的登入資料、夢境、留言和設定。公開的夢任何人都看得到，私人的夢只有你能看。")
    HandleField(handle)
    Select("偏好語言", language, languageChoices) { language = it }
    ConsentTick(isAgreed) { isAgreed = it }
    ErrorText(doing.error)
    Actions {
        Button("取消", onCancel, look = Look.Quiet, isEnabled = !doing.isBusy)
        DoingButton("同意條款並完成註冊", doing, isEnabled = isAgreed && handle.availability == Availability.Free) {
            doing.run { viewModel.register(credential, handle.handle, language) }
        }
    }
}

@Composable
internal fun ConsentForm(doing: Doing, onDecline: () -> Unit, onAccept: suspend () -> Unit) = Stack {
    var isAgreed by rememberSaveable { mutableStateOf(false) }
    Soft("只需要確認這一次，確認的時間會和你的個人檔案一起保存。")
    ConsentTick(isAgreed) { isAgreed = it }
    ErrorText(doing.error)
    Actions {
        Button("不同意並登出", onDecline, look = Look.Quiet, isEnabled = !doing.isBusy)
        DoingButton("同意並繼續", doing, isEnabled = isAgreed) { doing.run(onAccept) }
    }
}
