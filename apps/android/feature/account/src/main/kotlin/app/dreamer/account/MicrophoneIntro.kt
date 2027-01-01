package app.dreamer.account

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.PreferenceStore
import app.dreamer.engraving.Picture
import app.dreamer.ui.Button
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.Look
import app.dreamer.ui.Page
import app.dreamer.ui.PageHead
import app.dreamer.ui.Rows
import app.dreamer.ui.Rule
import app.dreamer.ui.Text
import app.dreamer.ui.rememberMicrophone
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.launch

private val points = listOf(
    "只在你按下麥克風時收音，離開 App 就會停。",
    "記夢時，手機的語音服務會把聲音轉成文字，通常由 Google 提供。夢貘只收到文字。",
)
private const val MESSAGES = "在私訊裡也能錄音，傳送前可以先聽。"

@HiltViewModel
internal class MicrophoneViewModel @Inject constructor(private val store: PreferenceStore) : ViewModel() {
    fun finish() {
        viewModelScope.launch { store.change { it.copy(knowsMicrophone = true) } }
    }
}

@Composable
fun MicrophoneIntro(onDone: () -> Unit) {
    val viewModel = hiltViewModel<MicrophoneViewModel>()
    val finish = {
        viewModel.finish()
        onDone()
    }
    val microphone = rememberMicrophone { finish() }
    BackHandler(onBack = finish)
    Page(Picture.Sky()) {
        PageHead("用說的記夢", note = "半夢半醒時不想打字，按下麥克風就能把夢說出來。")
        Rows {
            for (point in if (LocalCapabilities.current.social) points + MESSAGES else points) {
                Text(point, Modifier.padding(vertical = 16.dp))
                Rule()
            }
        }
        Stack(16.dp) {
            Button("允許使用麥克風", microphone::ask, Modifier.fillMaxWidth())
            Button("之後再說", finish, Modifier.fillMaxWidth(), Look.Quiet)
        }
    }
}
