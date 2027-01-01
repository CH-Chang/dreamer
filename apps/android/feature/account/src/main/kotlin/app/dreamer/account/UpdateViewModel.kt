package app.dreamer.account

import android.content.Context
import android.content.Intent
import android.provider.Settings
import androidx.core.net.toUri
import androidx.lifecycle.ViewModel
import app.dreamer.data.Loaded
import app.dreamer.data.Release
import app.dreamer.data.Releases
import app.dreamer.data.attempt
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal enum class UpdatePhase { Idle, Checking, Available, Downloading, Permission, Ready, Failed }

internal data class Update(
    val phase: UpdatePhase = UpdatePhase.Idle,
    val release: Release? = null,
    val progress: Int? = null,
    val note: String? = null,
    val hasFailed: Boolean = false,
) {
    val isBusy get() = phase == UpdatePhase.Downloading || phase == UpdatePhase.Permission || phase == UpdatePhase.Ready
    val isShown get() = release != null && phase != UpdatePhase.Idle && phase != UpdatePhase.Checking
}

@Singleton
internal class Updater @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val releases: Releases,
    private val scope: CoroutineScope,
) {
    private val shown = MutableStateFlow(Update())

    val update = shown.asStateFlow()
    val version: String = context.packageManager.getPackageInfo(context.packageName, 0).versionName.orEmpty()

    fun check(isManual: Boolean) {
        val now = shown.value
        if (now.isBusy || now.phase == UpdatePhase.Checking) return
        if (isManual) shown.value = Update(UpdatePhase.Checking)
        scope.launch {
            val found = attempt { releases.check(version).also { if (it == null) releases.clean() } }
            shown.update { if (it.isBusy) it else it.after(found, isManual) }
        }
    }

    fun download() {
        val release = shown.value.release ?: return
        if (shown.value.phase == UpdatePhase.Downloading) return
        shown.value = Update(UpdatePhase.Downloading, release)
        scope.launch {
            val result = attempt {
                releases.download(release) { progress -> shown.update { it.copy(progress = progress) } }
            }
            if (result is Loaded.Ready) install() else move(UpdatePhase.Failed)
        }
    }

    fun install() {
        val isAllowed = context.packageManager.canRequestPackageInstalls()
        move(if (isAllowed) UpdatePhase.Ready else UpdatePhase.Permission)
        try {
            if (isAllowed) context.install(releases.file) else context.startActivity(
                Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, "package:${context.packageName}".toUri())
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            )
        } catch (_: Exception) {
            move(UpdatePhase.Failed)
        }
    }

    fun resume() {
        val isWaiting = shown.value.phase == UpdatePhase.Permission
        if (isWaiting && context.packageManager.canRequestPackageInstalls()) install()
    }

    fun dismiss() {
        if (shown.value.phase != UpdatePhase.Downloading) move(UpdatePhase.Idle)
    }

    private fun move(phase: UpdatePhase) = shown.update { it.copy(phase = phase) }
}

internal fun Update.after(found: Loaded<Release?>, isManual: Boolean): Update {
    val release = (found as? Loaded.Ready)?.value
    return when {
        release != null -> Update(UpdatePhase.Available, release)
        found is Loaded.Ready -> Update(note = "目前已經是最新版本")
        isManual -> Update(note = "無法檢查更新，請確認網路連線後再試一次。", hasFailed = true)
        else -> this
    }
}

@HiltViewModel
internal class UpdateViewModel @Inject constructor(private val updater: Updater) : ViewModel() {
    private var hasChecked = false

    val update = updater.update
    val version get() = updater.version

    fun checkOnce() {
        if (hasChecked) return
        hasChecked = true
        updater.check(isManual = false)
    }

    fun check() = updater.check(isManual = true)

    fun download() = updater.download()

    fun install() = updater.install()

    fun resume() = updater.resume()

    fun dismiss() = updater.dismiss()
}
