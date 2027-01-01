package app.dreamer.messages

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.rememberTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import androidx.compose.ui.window.SecureFlagPolicy
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.IconButton
import app.dreamer.ui.LocalPalette

@Composable
internal fun Stage(
    isOpen: Boolean,
    title: String,
    onClose: () -> Unit,
    isSecure: Boolean = false,
    foot: @Composable () -> Unit = {},
    content: @Composable BoxScope.() -> Unit,
) {
    val presence = remember { MutableTransitionState(false) }
    presence.targetState = isOpen
    if (!presence.currentState && !presence.targetState) return
    val transition = rememberTransition(presence, "stage")
    val properties = DialogProperties(
        usePlatformDefaultWidth = false,
        decorFitsSystemWindows = false,
        securePolicy = if (isSecure) SecureFlagPolicy.SecureOn else SecureFlagPolicy.Inherit,
    )
    Dialog(onClose, properties) {
        val window = (LocalView.current.parent as? DialogWindowProvider)?.window
        SideEffect {
            window?.setDimAmount(0f)
            window?.setWindowAnimations(0)
        }
        transition.AnimatedVisibility({ it }, enter = fadeIn(tween(220)), exit = fadeOut(tween(160))) {
            Column(
                Modifier
                    .fillMaxSize()
                    .background(LocalPalette.current.panel)
                    .statusBarsPadding()
                    .navigationBarsPadding()
                    .semantics { paneTitle = title },
            ) {
                Row(Modifier.fillMaxWidth().padding(start = 24.dp, end = 16.dp, top = 12.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Heading(title, Modifier.weight(1f))
                    IconButton(Glyph.Close, "關閉", onClose)
                }
                Box(Modifier.weight(1f).fillMaxWidth(), Alignment.Center, content = content)
                foot()
            }
        }
    }
}
