package app.dreamer.account

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Row
import app.dreamer.ui.Sheet

@Composable
fun AppUpdate() {
    val viewModel = hiltViewModel<UpdateViewModel>()
    val update by viewModel.update.collectAsStateWithLifecycle()
    LaunchedEffect(viewModel) { viewModel.checkOnce() }
    LifecycleResumeEffect(viewModel) {
        viewModel.resume()
        onPauseOrDispose {}
    }
    Sheet(update.isShown, viewModel::dismiss, "發現新版本 ${update.release?.version.orEmpty()}", isAlert = true) {
        Stack(16.dp) {
            when (update.phase) {
                UpdatePhase.Available -> Question(
                    "有可用的更新，是否立即下載並安裝？", "稍後", "立即更新", viewModel::dismiss, viewModel::download,
                )
                UpdatePhase.Downloading -> Downloading(update.progress)
                UpdatePhase.Permission -> Question(
                    "請允許安裝未知來源應用程式，返回後將繼續安裝。", "稍後", "前往設定", viewModel::dismiss, viewModel::install,
                )
                UpdatePhase.Ready -> Question(
                    "更新已下載完成，若安裝畫面未自動開啟請點擊下方按鈕。", "關閉", "立即安裝", viewModel::dismiss, viewModel::install,
                )
                UpdatePhase.Failed -> Question(null, "關閉", "重試", viewModel::dismiss, viewModel::download)
                else -> Unit
            }
        }
    }
}

@Composable
private fun Question(text: String?, close: String, action: String, onClose: () -> Unit, onAction: () -> Unit) {
    if (text != null) Soft(text) else ErrorText("更新失敗，請確認網路連線後再試一次。")
    Actions {
        Button(close, onClose, look = Look.Ghost)
        Button(action, onAction)
    }
}

@Composable
private fun Downloading(progress: Int?) {
    val palette = LocalPalette.current
    val share by animateFloatAsState((progress ?: 0) / 100f, tween(150), label = "download")
    Soft(if (progress == null) "正在準備下載…" else "正在下載更新… $progress%")
    Box(
        Modifier
            .fillMaxWidth()
            .height(8.dp)
            .clip(CircleShape)
            .background(palette.raised)
            .drawBehind { drawRect(palette.accent, size = Size(size.width * share, size.height)) }
            .semantics {
                contentDescription = "下載更新進度"
                progressBarRangeInfo = ProgressBarRangeInfo((progress ?: 0).toFloat(), 0f..100f)
            },
    )
}

@Composable
internal fun UpdateRow() {
    val viewModel = hiltViewModel<UpdateViewModel>()
    val update by viewModel.update.collectAsStateWithLifecycle()
    Row(
        label = "檢查更新",
        glyph = Glyph.Refresh,
        hint = "目前版本 ${viewModel.version}",
        isBusy = update.phase == UpdatePhase.Checking,
        isEnabled = update.phase != UpdatePhase.Downloading,
        onClick = viewModel::check,
    )
    RowNote(update.note, isWarning = update.hasFailed)
}
