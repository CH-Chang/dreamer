package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Circle
import app.dreamer.data.Dream
import app.dreamer.data.User
import app.dreamer.data.Visibility
import app.dreamer.engraving.Beast
import app.dreamer.ui.Avatar
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Place
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.ink
import app.dreamer.ui.share

private class Counter(val label: String, val isCounted: (Dream) -> Boolean)

private val counters = listOf(
    Counter("夢") { true },
    Counter("公開") { it.visibility == Visibility.Public },
    Counter("私人") { it.visibility == Visibility.Private },
)

@Composable
internal fun Portrait(user: User, dreams: List<Dream>?, viewModel: MeViewModel) = Stack {
    val navigator = LocalNavigator.current
    val context = LocalContext.current
    val can = LocalCapabilities.current
    Beast(dreams?.size ?: 0, Modifier.align(Alignment.CenterHorizontally).widthIn(max = 320.dp).fillMaxWidth())
    Stack(8.dp) {
        Avatar(user.avatarUrl, user.handle, 56.dp)
        Heading(user.name, style = Type.title)
        if (can.handles) Text("@${user.handle}", style = Type.small, color = LocalPalette.current.accent)
        if (user.bio.isNotEmpty()) Text(user.bio, Modifier.widthIn(max = 420.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
            for (counter in if (can.visibility) counters else counters.take(1)) Count(counter.label, dreams?.count(counter.isCounted))
        }
        if (can.social) Follows(user.handle, viewModel)
        FlowRow(Modifier.offset(x = (-10).dp), Arrangement.spacedBy(4.dp)) {
            Button("編輯個人檔案", { navigator.go(Place.EditProfile) }, look = Look.Quiet, glyph = Glyph.Edit)
            if (can.sharing) Button(
                label = "分享我的頁面",
                onClick = { context.share("@${user.handle} 的夢境\n${viewModel.pageOf(user.handle)}") },
                look = Look.Quiet,
                glyph = Glyph.Share,
            )
        }
    }
}

@Composable
private fun Follows(handle: String, viewModel: MeViewModel) {
    val navigator = LocalNavigator.current
    val profile by viewModel.profile.collectAsStateWithLifecycle(null)
    Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
        Count("關注者", profile?.followers, Modifier.ink { navigator.go(Place.People(Circle.Followers, handle)) })
        Count("關注中", profile?.following, Modifier.ink { navigator.go(Place.People(Circle.Following, handle)) })
    }
}

@Composable
private fun Count(label: String, value: Int?, modifier: Modifier = Modifier) = Row(
    modifier.heightIn(min = 44.dp).padding(vertical = 8.dp),
    Arrangement.spacedBy(8.dp),
    Alignment.Bottom,
) {
    Dim(label)
    Text(value?.toString() ?: "…", style = Type.head)
}
