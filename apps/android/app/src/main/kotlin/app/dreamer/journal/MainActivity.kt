package app.dreamer.journal

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.speech.SpeechRecognizer
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.account.InterfaceChooser
import app.dreamer.data.AppInterface
import app.dreamer.data.InterfaceStore
import app.dreamer.data.Preferences
import app.dreamer.data.ThemeChoice
import app.dreamer.ui.DreamerTheme
import app.dreamer.ui.hasMicrophone
import app.dreamer.web.openWeb
import coil3.ImageLoader
import coil3.SingletonImageLoader
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var images: ImageLoader
    @Inject lateinit var interfaces: InterfaceStore

    private val viewModel by viewModels<MainViewModel>()

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen().setKeepOnScreenCondition { viewModel.opening.value == null }
        super.onCreate(savedInstanceState)
        if (interfaces.choice == AppInterface.Web) return openWeb()
        enableEdgeToEdge()
        SingletonImageLoader.setSafe { images }
        if (savedInstanceState == null) openLink(intent)
        setContent {
            val opening by viewModel.opening.collectAsStateWithLifecycle()
            var choice by remember { mutableStateOf(interfaces.choice) }
            opening?.let {
                if (choice == null) Choosing(it.preferences) { chosen ->
                    interfaces.choose(chosen)
                    if (chosen == AppInterface.Web) openWeb() else choice = chosen
                }
                else Opened(it)
            }
        }
    }

    private fun openWeb() {
        openWeb(intent)
        finish()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        openLink(intent)
    }

    private fun openLink(intent: Intent) {
        if (intent.action == Intent.ACTION_VIEW) viewModel.link.value = intent.data?.let(::placeOf)
    }

    @Composable
    private fun Choosing(preferences: Preferences, onChoose: (AppInterface) -> Unit) {
        SystemLook(preferences)
        DreamerTheme(preferences.theme, preferences.motion) { InterfaceChooser(onChoose) }
    }

    @Composable
    private fun Opened(opening: Opening) {
        val (user, hasExpired, preferences) = opening
        val unread by viewModel.unread.collectAsStateWithLifecycle()
        val link by viewModel.link.collectAsStateWithLifecycle()
        SystemLook(preferences)
        DreamerTheme(preferences.theme, preferences.motion) {
            Gate(opening, introducesMicrophone(preferences)) {
                DreamerApp(user, hasExpired, unread, link) { viewModel.link.value = null }
            }
        }
    }

    @Composable
    private fun introducesMicrophone(preferences: Preferences): Boolean {
        val isUseful = remember { SpeechRecognizer.isRecognitionAvailable(this) && !hasMicrophone() }
        return isUseful && !preferences.knowsMicrophone
    }

    @Composable
    private fun SystemLook(preferences: Preferences) {
        val followsDark = isSystemInDarkTheme()
        val isDark = if (preferences.theme == ThemeChoice.System) followsDark else preferences.theme == ThemeChoice.Dark
        LaunchedEffect(isDark) {
            val bars = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { isDark }
            enableEdgeToEdge(bars, bars)
        }
    }
}
