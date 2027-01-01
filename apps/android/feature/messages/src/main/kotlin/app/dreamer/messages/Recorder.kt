package app.dreamer.messages

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.MediaRecorder
import android.os.Build
import android.os.SystemClock
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.dreamer.data.notice
import java.io.File
import java.io.IOException
import kotlin.math.roundToInt
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

internal const val MAX_RECORDING_SECONDS = 300
internal const val MICROPHONE_REFUSED = "允許使用麥克風後才能錄音"
private val silentInputs = setOf(AudioDeviceInfo.TYPE_TELEPHONY, AudioDeviceInfo.TYPE_FM_TUNER, AudioDeviceInfo.TYPE_TV_TUNER)
private const val TICK_MS = 250L
private const val BIT_RATE = 96_000
private const val SAMPLE_RATE = 44_100

@Stable
internal class Recorder(
    private val context: Context,
    private val files: FilePreparation,
    private val scope: CoroutineScope,
    private val onRecorded: (PreparedFile) -> Unit,
) {
    var isStarting by mutableStateOf(false)
    var isRecording by mutableStateOf(false)
        private set
    var seconds by mutableIntStateOf(0)
        private set
    var error by mutableStateOf<String?>(null)
    private val audio = context.getSystemService(AudioManager::class.java)
    private var recorder: MediaRecorder? = null
    private var file: File? = null
    private var startedAt = 0L
    private var ticking: Job? = null

    private val elapsed get() = (SystemClock.elapsedRealtime() - startedAt) / 1000f

    fun start() {
        if (recorder != null) return
        error = null
        seconds = 0
        val target = files.blank("m4a")
        val next = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(context) else oldRecorder()
        try {
            next.record(target)
        } catch (_: IOException) {
            return fail(next, target)
        } catch (_: RuntimeException) {
            return fail(next, target)
        }
        recorder = next
        file = target
        startedAt = SystemClock.elapsedRealtime()
        isStarting = false
        isRecording = true
        ticking = scope.launch {
            while (isActive) {
                delay(TICK_MS)
                seconds = elapsed.toInt()
                if (elapsed >= MAX_RECORDING_SECONDS) finish(true)
            }
        }
    }

    fun finish(keeps: Boolean) {
        isStarting = false
        val current = recorder ?: return
        val target = file ?: return
        val length = elapsed.roundToInt().coerceIn(1, MAX_RECORDING_SECONDS)
        recorder = null
        file = null
        isRecording = false
        ticking?.cancel()
        val isWritten = runCatching { current.stop() }.isSuccess
        current.release()
        if (!keeps) {
            target.delete()
            return
        }
        try {
            if (!isWritten) target.writeBytes(ByteArray(0))
            onRecorded(files.recording(target, length))
        } catch (failure: IOException) {
            target.delete()
            error = failure.notice
        }
    }

    private fun MediaRecorder.record(target: File) {
        setAudioSource(MediaRecorder.AudioSource.MIC)
        setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        setAudioEncodingBitRate(BIT_RATE)
        setAudioSamplingRate(SAMPLE_RATE)
        setOutputFile(target.path)
        setOnErrorListener { _, _, _ -> finish(true) }
        prepare()
        start()
    }

    private fun fail(failed: MediaRecorder, target: File) {
        failed.release()
        target.delete()
        isStarting = false
        error = when {
            !hasMicrophone() -> "找不到麥克風"
            isBusy() -> "麥克風正在被其他程式使用"
            else -> "無法開始錄音，請再試一次"
        }
    }

    private fun hasMicrophone() = audio.getDevices(AudioManager.GET_DEVICES_INPUTS).any { it.type !in silentInputs }

    private fun isBusy() = audio.mode != AudioManager.MODE_NORMAL || audio.activeRecordingConfigurations.isNotEmpty()

    @Suppress("DEPRECATION")
    private fun oldRecorder() = MediaRecorder()
}
