package app.dreamer.messages

import android.content.res.Configuration
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.OpenDocument
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.ui.Beat
import app.dreamer.ui.Button
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Feel
import app.dreamer.ui.Field
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Microphone
import app.dreamer.ui.Text
import app.dreamer.ui.hasMicrophone
import app.dreamer.ui.openAppSettings
import app.dreamer.ui.popping
import app.dreamer.ui.rememberFeel
import app.dreamer.ui.rememberMicrophone

private val accepted = arrayOf("image/*", "video/*", "audio/*")

@Composable
internal fun ComposerBar(composer: Composer, modifier: Modifier = Modifier, focus: FocusRequester = remember { FocusRequester() }) {
    val context = LocalContext.current
    val recorder = composer.recorder
    val microphone = rememberMicrophone { isAllowed ->
        if (isAllowed) recorder.start() else {
            recorder.isStarting = false
            recorder.error = MICROPHONE_REFUSED
        }
    }
    val preparing by composer.preparing.state.collectAsStateWithLifecycle()
    val sending by composer.sending.state.collectAsStateWithLifecycle()
    var shown by remember { mutableStateOf(composer.file) }
    composer.file?.let { shown = it }

    LifecycleStartEffect(recorder) { onStopOrDispose { recorder.finish(true) } }

    Column(modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
        AnimatedVisibility(composer.file != null, enter = fadeIn() + expandVertically(), exit = fadeOut() + shrinkVertically()) {
            shown?.let { ComposerFile(it, composer, sending.isBusy) }
        }
        ErrorText(sending.notice ?: preparing.notice ?: composer.note ?: recorder.error)
        if (recorder.error != null && microphone.isDenied) {
            Button("開啟系統設定", context::openAppSettings, look = Look.Quiet, isSmall = true)
        }
        if (recorder.isRecording || recorder.isStarting) RecordingRow(recorder)
        else WritingRow(composer, preparing.isBusy, sending.isBusy, focus, microphone)
    }
}

@Composable
private fun RecordingRow(recorder: Recorder) {
    val warn = LocalPalette.current.warn
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        IconButton(Glyph.Trash, "取消錄音", { recorder.finish(false) })
        Row(Modifier.weight(1f), Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally)) {
            Text(if (recorder.isStarting) "準備錄音" else "錄音中", color = warn)
            Text("${clockLength(recorder.seconds)} / ${clockLength(MAX_RECORDING_SECONDS)}", color = warn, align = TextAlign.End)
        }
        IconButton(Glyph.Stop, "完成錄音", { recorder.finish(true) })
    }
}

@Composable
private fun WritingRow(composer: Composer, isPreparing: Boolean, isSending: Boolean, focus: FocusRequester, microphone: Microphone) {
    val context = LocalContext.current
    val voice = LocalVoice.current
    val recorder = composer.recorder
    val feel = rememberFeel()
    val send = {
        if (composer.hasContent) feel(Feel.Done)
        composer.submit()
    }
    val pick = rememberLauncherForActivityResult(OpenDocument()) { uri: Uri? -> uri?.let { composer.add(listOf(it)) } }
    val configuration = LocalConfiguration.current
    val hasKeys = configuration.keyboard == Configuration.KEYBOARD_QWERTY &&
        configuration.hardKeyboardHidden == Configuration.HARDKEYBOARDHIDDEN_NO
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), Alignment.Bottom) {
        if (composer.canAttach) {
            IconButton(Glyph.Attach, "加入圖片、影片或音訊", { pick.launch(accepted) }, isEnabled = !isPreparing && !isSending)
        }
        Field(
            state = composer.text,
            modifier = Modifier.weight(1f).focusRequester(focus).onPreviewKeyEvent {
                val sends = hasKeys && it.key == Key.Enter && !it.isShiftPressed && composer.text.composition == null
                if (sends && it.type == KeyEventType.KeyDown) send()
                sends
            },
            name = "訊息",
            placeholder = "寫訊息",
            isReadOnly = isSending,
            max = MAX_MESSAGE_LENGTH,
            lines = TextFieldLineLimits.MultiLine(1, 5),
            showsCount = false,
        )
        val canSend = composer.hasContent && !isPreparing
        AnimatedContent(
            targetState = composer.canAttach && !canSend && !isPreparing,
            transitionSpec = {
                val enter = fadeIn(tween(Beat.SHORT)) + scaleIn(popping(), 0.6f)
                enter togetherWith fadeOut(tween(Beat.TOUCH)) + scaleOut(tween(Beat.QUICK), 0.6f)
            },
            label = "send",
        ) { isMic ->
            if (isMic) IconButton(Glyph.Mic, "錄音", {
                voice.pause()
                if (context.hasMicrophone()) recorder.start() else {
                    recorder.error = null
                    recorder.isStarting = true
                    microphone.ask()
                }
            })
            else IconButton(Glyph.Send, "傳送", send, isEnabled = canSend && !isSending, color = LocalPalette.current.accent)
        }
    }
}
