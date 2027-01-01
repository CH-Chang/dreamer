package app.dreamer.account

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.MotionChoice
import app.dreamer.data.ThemeChoice
import app.dreamer.data.User
import app.dreamer.data.UserPatch
import app.dreamer.engraving.Pace
import app.dreamer.ui.Choice
import app.dreamer.ui.ChoiceGroup
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.Select
import app.dreamer.ui.visibilityChoices

private val themes = listOf(
    Choice(ThemeChoice.System, "跟隨系統"),
    Choice(ThemeChoice.Light, "淺色"),
    Choice(ThemeChoice.Dark, "深色"),
)
private val motions = listOf(
    Choice(MotionChoice.Auto, "自動"),
    Choice(MotionChoice.Full, "完整"),
    Choice(MotionChoice.Reduced, "減少"),
)
private val keepsakes = listOf(Choice(true, "顯示"), Choice(false, "不顯示"))

@Composable
internal fun PreferenceSection(user: User, viewModel: SettingsViewModel) = Section("偏好", 24.dp) {
    val preferences by viewModel.preferences.collectAsStateWithLifecycle()
    val saving = rememberDoing(viewModel)
    ChoiceGroup("外觀", preferences.theme, themes) { theme -> viewModel.prefer { it.copy(theme = theme) } }
    Stack(4.dp) {
        ChoiceGroup("動畫", preferences.motion, motions) { motion -> viewModel.prefer { it.copy(motion = motion) } }
        if (preferences.motion == MotionChoice.Auto && Pace.isSlow) Dim("這台裝置畫動畫比較吃力，已經自動減少。")
    }
    Stack(4.dp) {
        ChoiceGroup("夢留下的東西", preferences.showsKeepsakes, keepsakes) { shows ->
            viewModel.prefer { it.copy(showsKeepsakes = shows) }
        }
        Dim("依夢見的意象，在這台裝置上挑一本書、一首曲子或一件小事。")
    }
    if (LocalCapabilities.current.visibility) ChoiceGroup("新的夢，預設誰看得到", user.defaultVisibility, visibilityChoices, isEnabled = !saving.isBusy) {
        saving.run { viewModel.update(UserPatch(defaultVisibility = it)) }
    }
    Stack(4.dp) {
        Select("偏好語言", user.language, languageChoices, isEnabled = !saving.isBusy) {
            saving.run { viewModel.update(UserPatch(language = it)) }
        }
        Dim("影響 AI 漫畫與影片的風格。")
    }
    ErrorText(saving.error)
}
