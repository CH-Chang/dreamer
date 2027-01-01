package app.dreamer.journal

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import app.dreamer.account.AiStep
import app.dreamer.account.ConnectionSetup
import app.dreamer.account.MicrophoneIntro
import app.dreamer.ui.LocalCapabilities

@Composable
internal fun Gate(opening: Opening, introducesMicrophone: Boolean, content: @Composable () -> Unit) {
    val (user, _, _, connection) = opening
    CompositionLocalProvider(LocalCapabilities provides connection.capabilities) {
        when {
            connection.mode == null -> ConnectionSetup()
            introducesMicrophone -> MicrophoneIntro {}
            connection.offersAi && user != null -> AiStep()
            else -> content()
        }
    }
}
