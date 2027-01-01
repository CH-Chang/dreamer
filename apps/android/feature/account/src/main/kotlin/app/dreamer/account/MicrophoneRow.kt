package app.dreamer.account

import android.speech.SpeechRecognizer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import app.dreamer.ui.Glyph
import app.dreamer.ui.Row
import app.dreamer.ui.openAppSettings
import app.dreamer.ui.rememberMicrophone

private enum class MicrophoneAccess(val hint: String, val action: String?) {
    Missing("這台裝置沒有語音辨識服務，不能用語音輸入", null),
    Granted("已允許，只在你按下麥克風時收音", "系統設定"),
    Denied("麥克風權限已關閉", "系統設定"),
    Unasked("還沒允許使用麥克風", "允許"),
}

@Composable
internal fun MicrophoneRow() {
    val context = LocalContext.current
    val isAvailable = remember { SpeechRecognizer.isRecognitionAvailable(context) }
    val microphone = rememberMicrophone()
    val access = when {
        !isAvailable -> MicrophoneAccess.Missing
        microphone.isGranted -> MicrophoneAccess.Granted
        microphone.isDenied -> MicrophoneAccess.Denied
        else -> MicrophoneAccess.Unasked
    }
    val act = { if (access == MicrophoneAccess.Unasked) microphone.ask() else context.openAppSettings() }
    Row("麥克風", glyph = Glyph.Mic, hint = access.hint, value = access.action, onClick = act.takeIf { isAvailable })
}
