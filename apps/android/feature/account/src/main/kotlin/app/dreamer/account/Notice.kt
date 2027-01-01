package app.dreamer.account

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.AccountRepository
import app.dreamer.ui.Corner
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.LocalDock
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Swift
import app.dreamer.ui.Text
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject

@HiltViewModel
internal class SessionViewModel @Inject constructor(account: AccountRepository) : ViewModel() {
    val hasExpired = account.hasExpired
}

@Composable
fun SessionNotice() {
    val hasExpired by hiltViewModel<SessionViewModel>().hasExpired.collectAsStateWithLifecycle()
    var isDismissed by remember(hasExpired) { mutableStateOf(false) }
    Notice("登入已過期，請重新登入".takeIf { hasExpired && !isDismissed }) { isDismissed = true }
}

@Composable
internal fun Notice(text: String?, onClose: () -> Unit) = NoticeBar(text) { IconButton(Glyph.Close, "關閉通知", onClose) }

@Composable
internal fun NoticeBar(text: String?, end: @Composable () -> Unit) {
    val palette = LocalPalette.current
    var shown by remember { mutableStateOf("") }
    if (text != null) shown = text
    Box(Modifier.fillMaxSize().padding(start = 16.dp, end = 16.dp, bottom = LocalDock.current + 16.dp), Alignment.BottomCenter) {
        AnimatedVisibility(
            visible = text != null,
            enter = fadeIn(tween(350, easing = Swift)) + slideInVertically(tween(350, easing = Swift)) { it / 2 },
            exit = fadeOut(tween(200)) + slideOutVertically(tween(200)) { it / 4 },
        ) {
            Row(
                modifier = Modifier
                    .background(palette.panel, Corner)
                    .border(1.dp, palette.line, Corner)
                    .padding(start = 20.dp, top = 4.dp, end = 4.dp, bottom = 4.dp)
                    .semantics { liveRegion = LiveRegionMode.Polite },
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(shown, Modifier.weight(1f, fill = false))
                end()
            }
        }
    }
}
