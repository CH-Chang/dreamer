package app.dreamer.people

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.dreamer.data.Author
import app.dreamer.data.Circle
import app.dreamer.data.Profile
import app.dreamer.social.PersonSheet
import app.dreamer.social.RelationButton
import app.dreamer.ui.Avatar
import app.dreamer.ui.BackButton
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.IconButton
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Look
import app.dreamer.ui.Place
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.ink

internal val Circle.title get() = when (this) {
    Circle.Followers -> "關注者"
    Circle.Following -> "關注中"
    Circle.Friends -> "好友"
    Circle.Blocked -> "封鎖名單"
}

@Composable
internal fun PersonHead(profile: Profile) = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    val navigator = LocalNavigator.current
    val isBlocked = profile.relation?.blocked == true
    BackButton(navigator::back, "回上一頁")
    Row(horizontalArrangement = Arrangement.spacedBy(20.dp), verticalAlignment = Alignment.CenterVertically) {
        Avatar(profile.avatarUrl, profile.handle, 72.dp)
        Column(Modifier.weight(1f)) {
            Heading(profile.name, style = Type.title)
            Text("@${profile.handle}", style = Type.small, color = LocalPalette.current.accent)
            if (profile.bio.isNotEmpty()) Text(profile.bio, Modifier.widthIn(max = 420.dp))
            if (!isBlocked) Dim("${profile.publicDreams} 個公開的夢")
        }
    }
    if (!isBlocked) Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
        FollowCount(Circle.Followers, profile.handle, profile.followers)
        FollowCount(Circle.Following, profile.handle, profile.following)
    }
    PersonActions(profile, isBlocked)
}

@Composable
private fun FollowCount(circle: Circle, handle: String, count: Int) {
    val navigator = LocalNavigator.current
    Row(
        modifier = Modifier.ink { navigator.go(Place.People(circle, handle)) }.heightIn(min = 44.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Dim(circle.title, Modifier.alignByBaseline())
        Text("$count", Modifier.alignByBaseline(), Type.head)
    }
}

@Composable
private fun PersonActions(profile: Profile, isBlocked: Boolean) {
    val navigator = LocalNavigator.current
    val user = LocalUser.current
    var chosen by remember { mutableStateOf<Author?>(null) }
    if (profile.handle == user?.handle) return
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        RelationButton(profile.handle, profile.relation, name = profile.name)
        if (!isBlocked) {
            Button(
                label = "傳訊息",
                onClick = { if (user == null) navigator.signIn() else navigator.go(Place.Conversation(profile.handle)) },
                look = Look.Quiet,
                glyph = Glyph.Comment,
            )
        }
        if (user != null) IconButton(
            glyph = Glyph.More,
            label = "${profile.name} 的更多選項",
            onClick = { chosen = Author(profile.handle, profile.name, profile.avatarUrl) },
        )
    }
    PersonSheet(chosen, { chosen = null })
}
