package app.dreamer.account

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.rememberTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import app.dreamer.engraving.LocalScene
import app.dreamer.engraving.Scene
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Navigator
import app.dreamer.ui.Place
import app.dreamer.ui.Tide

@Composable
internal fun ReadingAside(content: @Composable () -> Unit) {
    var isOpen by rememberSaveable { mutableStateOf(false) }
    var isPrivacy by rememberSaveable { mutableStateOf(false) }
    val reader = remember {
        object : Navigator {
            override fun go(place: Place) {
                isPrivacy = place == Place.Privacy
                isOpen = true
            }

            override fun back() {
                isOpen = false
            }

            override fun signIn() = Unit
        }
    }
    CompositionLocalProvider(LocalNavigator provides reader) {
        content()
        Aside(isOpen, reader::back) { if (isPrivacy) PrivacyScreen() else TermsScreen() }
    }
}

@Composable
private fun Aside(isOpen: Boolean, onClose: () -> Unit, content: @Composable () -> Unit) {
    val presence = remember { MutableTransitionState(false) }
    presence.targetState = isOpen
    if (!presence.currentState && !presence.targetState) return
    val transition = rememberTransition(presence, "aside")
    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        val window = (LocalView.current.parent as? DialogWindowProvider)?.window
        SideEffect {
            window?.setDimAmount(0f)
            window?.setWindowAnimations(0)
        }
        transition.AnimatedVisibility(
            visible = { it },
            enter = fadeIn(tween(300)) + slideInVertically(tween(400, easing = Tide)) { it / 10 },
            exit = fadeOut(tween(160)),
        ) {
            val scene = remember { Scene() }
            CompositionLocalProvider(LocalScene provides scene) {
                Box(Modifier.fillMaxSize().background(LocalPalette.current.ground)) { content() }
            }
        }
    }
}
