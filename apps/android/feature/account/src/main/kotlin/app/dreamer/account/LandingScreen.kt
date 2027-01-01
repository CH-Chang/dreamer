package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.unit.dp
import app.dreamer.engraving.LocalScene
import app.dreamer.engraving.Picture
import app.dreamer.ui.Button
import app.dreamer.ui.Heading
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Look
import app.dreamer.ui.Page
import app.dreamer.ui.Place
import app.dreamer.ui.Text
import app.dreamer.ui.Type

private const val BEAST_DREAMS = 90

@Composable
fun LandingScreen() = Page(Picture.Sky(dreams = BEAST_DREAMS), spacing = 0.dp) {
    val navigator = LocalNavigator.current
    val scene = LocalScene.current
    val isSignedIn = LocalUser.current != null
    val wasSignedIn = remember { isSignedIn }
    var center by remember { mutableStateOf(Offset.Zero) }
    LaunchedEffect(isSignedIn) { if (isSignedIn && !wasSignedIn) scene.fly(center) }
    Heading("夢貘", style = Type.grand)
    Text("把夢交給我，\n醒來還找得到", Modifier.padding(top = 8.dp), Type.head, LocalPalette.current.dim)
    Stack(8.dp, Modifier.padding(top = 24.dp, bottom = 16.dp).onGloballyPositioned { center = it.boundsInWindow().center }) {
        SignInPanel()
        if (LocalCapabilities.current.community) Button("探索", { navigator.go(Place.Explore) }, Modifier.offset(x = (-10).dp), Look.Quiet)
    }
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally)) {
        Button("隱私權聲明", { navigator.go(Place.Privacy) }, look = Look.Quiet, isSmall = true)
        Button("服務條款", { navigator.go(Place.Terms) }, look = Look.Quiet, isSmall = true)
    }
}
