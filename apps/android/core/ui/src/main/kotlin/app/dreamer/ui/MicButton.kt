package app.dreamer.ui

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect

private const val REFUSED = "允許使用麥克風後才能語音輸入"
private const val INTERRUPTED = "語音輸入中斷，請再試一次"

@Stable
class Dictation internal constructor(private val context: Context, private val onText: (String) -> Unit) : RecognitionListener {
    var isListening by mutableStateOf(false)
        private set
    internal var error by mutableStateOf<String?>(null)
    private var recognizer: SpeechRecognizer? = null
    private var heard = ""

    private val request = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-TW")
        .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)

    internal fun start() {
        finish()
        error = null
        isListening = true
        recognizer = SpeechRecognizer.createSpeechRecognizer(context).also {
            it.setRecognitionListener(this)
            it.startListening(request)
        }
    }

    internal fun stop() {
        isListening = false
        recognizer?.stopListening()
    }

    internal fun interrupt() {
        if (isListening) error = INTERRUPTED
        finish()
    }

    fun finish() {
        isListening = false
        recognizer?.destroy()
        recognizer = null
        write()
    }

    private fun hear(results: Bundle?) {
        results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.ifEmpty { null }?.let { heard = it }
    }

    private fun write() {
        val text = heard
        heard = ""
        if (text.isNotEmpty()) onText(text)
    }

    override fun onPartialResults(partialResults: Bundle?) = hear(partialResults)

    override fun onResults(results: Bundle) {
        hear(results)
        write()
        if (isListening) recognizer?.startListening(request) else finish()
    }

    override fun onError(code: Int) {
        val isQuiet = code == SpeechRecognizer.ERROR_NO_MATCH || code == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
        if (isQuiet && isListening) {
            write()
            recognizer?.startListening(request)
            return
        }
        if (isListening) error = when (code) {
            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> REFUSED
            SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ->
                "手機的語音服務無法辨識中文，請在語音設定下載中文。"
            SpeechRecognizer.ERROR_AUDIO -> "找不到麥克風"
            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT,
            SpeechRecognizer.ERROR_SERVER, SpeechRecognizer.ERROR_SERVER_DISCONNECTED -> "網路不穩，無法辨識語音"
            else -> INTERRUPTED
        }
        finish()
    }

    override fun onReadyForSpeech(params: Bundle?) = Unit
    override fun onBeginningOfSpeech() = Unit
    override fun onRmsChanged(rmsdB: Float) = Unit
    override fun onBufferReceived(buffer: ByteArray?) = Unit
    override fun onEndOfSpeech() = Unit
    override fun onEvent(eventType: Int, params: Bundle?) = Unit
}

@Composable
fun rememberDictation(onText: (String) -> Unit): Dictation {
    val context = LocalContext.current
    val latest by rememberUpdatedState(onText)
    val dictation = remember { Dictation(context) { latest(it) } }
    LifecycleStartEffect(dictation) { onStopOrDispose { dictation.interrupt() } }
    return dictation
}

@Composable
fun MicButton(dictation: Dictation, modifier: Modifier = Modifier, isEnabled: Boolean = true) {
    val context = LocalContext.current
    if (remember { !SpeechRecognizer.isRecognitionAvailable(context) }) return
    val microphone = rememberMicrophone { isAllowed -> if (isAllowed) dictation.start() else dictation.error = REFUSED }
    LaunchedEffect(isEnabled) { if (!isEnabled) dictation.finish() }
    val palette = LocalPalette.current
    val isRefused = dictation.error == REFUSED
    val isClosed = isRefused && microphone.isDenied
    Column(modifier, horizontalAlignment = Alignment.End) {
        Box(contentAlignment = Alignment.Center) {
            if (dictation.isListening) Wave()
            IconButton(
                glyph = Glyph.Mic,
                label = if (dictation.isListening) "停止錄音" else "開始語音輸入",
                onClick = {
                    if (dictation.isListening) dictation.stop()
                    else if (context.hasMicrophone()) dictation.start()
                    else microphone.ask()
                },
                modifier = if (dictation.isListening) Modifier.border(1.dp, palette.warn, CircleShape) else Modifier,
                isEnabled = isEnabled,
                isSelected = dictation.isListening,
                color = if (dictation.isListening) palette.warn else LocalContentColor.current,
            )
        }
        if (!(isRefused && microphone.isGranted)) {
            ErrorText(if (isClosed) "麥克風權限已關閉" else dictation.error, Modifier.widthIn(max = 256.dp))
        }
        if (isClosed) Button("開啟系統設定", context::openAppSettings, look = Look.Quiet, isSmall = true)
    }
}

@Composable
private fun Wave() {
    val reach = rememberInfiniteTransition(label = "mic")
        .animateFloat(0f, 1f, infiniteRepeatable(tween(1600, easing = LinearOutSlowInEasing)), label = "wave")
    val color = LocalPalette.current.warn
    Box(
        Modifier
            .size(44.dp)
            .graphicsLayer {
                scaleX = 1 + 0.7f * reach.value
                scaleY = scaleX
                alpha = 1 - reach.value
            }
            .border(1.dp, color, CircleShape),
    )
}
