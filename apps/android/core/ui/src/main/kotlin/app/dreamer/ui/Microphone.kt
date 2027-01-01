package app.dreamer.ui

import android.Manifest.permission.RECORD_AUDIO
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import androidx.lifecycle.compose.LifecycleResumeEffect

private const val FILE = "microphone"
private const val DENIED = "denied"

fun Context.hasMicrophone() = ContextCompat.checkSelfPermission(this, RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

fun Context.openAppSettings() =
    startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))

@Stable
class Microphone internal constructor(private val context: Context, private val activity: Activity?) {
    private val saved = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    var isGranted by mutableStateOf(context.hasMicrophone())
        private set
    var isDenied by mutableStateOf(!isGranted && saved.getBoolean(DENIED, false))
        private set
    internal var request: () -> Unit = {}

    fun ask() = request()

    internal fun refresh() {
        isGranted = context.hasMicrophone()
        keep(!isGranted && saved.getBoolean(DENIED, false))
    }

    internal fun answer(isAllowed: Boolean) {
        isGranted = isAllowed
        keep(!isAllowed && activity?.shouldShowRequestPermissionRationale(RECORD_AUDIO) != true)
    }

    private fun keep(denied: Boolean) {
        isDenied = denied
        if (saved.getBoolean(DENIED, false) != denied) saved.edit { putBoolean(DENIED, denied) }
    }
}

@Composable
fun rememberMicrophone(onAnswer: (Boolean) -> Unit = {}): Microphone {
    val context = LocalContext.current
    val activity = LocalActivity.current
    val microphone = remember(context, activity) { Microphone(context, activity) }
    val launcher = rememberLauncherForActivityResult(RequestPermission()) { isAllowed ->
        microphone.answer(isAllowed)
        onAnswer(isAllowed)
    }
    microphone.request = { launcher.launch(RECORD_AUDIO) }
    LifecycleResumeEffect(microphone) {
        microphone.refresh()
        onPauseOrDispose {}
    }
    return microphone
}
