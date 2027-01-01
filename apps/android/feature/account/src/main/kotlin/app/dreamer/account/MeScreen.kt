package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Circle
import app.dreamer.data.Loaded
import app.dreamer.data.Role
import app.dreamer.data.User
import app.dreamer.data.Visibility
import app.dreamer.social.TileWall
import app.dreamer.social.tile
import app.dreamer.ui.Button
import app.dreamer.ui.Chip
import app.dreamer.ui.Glyph
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalUser
import app.dreamer.ui.MessageBox
import app.dreamer.ui.Place
import app.dreamer.ui.Row
import app.dreamer.ui.Rows

private val filters = listOf(null to "全部", Visibility.Public to "公開", Visibility.Private to "私人")

private val menu = listOf(
    Triple(Place.Settings, "設定", Glyph.Settings),
    Triple(Place.Categories, "類別", Glyph.Folder),
    Triple(Place.Search(), "搜尋", Glyph.Search),
    Triple(Place.Privacy, "隱私權聲明", Glyph.Shield),
    Triple(Place.Terms, "服務條款", Glyph.Text),
    Triple(Place.About, "關於", Glyph.Night),
)

@Composable
fun MeScreen() {
    val user = LocalUser.current ?: return
    val navigator = LocalNavigator.current
    val viewModel = hiltViewModel<MeViewModel>()
    val can = LocalCapabilities.current
    val gallery by viewModel.gallery.collectAsStateWithLifecycle()
    val dreams = (gallery as? Loaded.Ready)?.value
    val notice = (gallery as? Loaded.Failed)?.notice
    var filter by rememberSaveable { mutableStateOf<Visibility?>(null) }
    val tiles = remember(dreams, filter, notice) {
        if (notice != null) emptyList()
        else dreams?.filter { filter == null || it.visibility == filter }?.map { it.tile() }
    }
    TileWall(
        tiles = tiles,
        onOpen = { navigator.go(Place.Dream(it.id)) },
        header = {
            Stack(24.dp) {
                Portrait(user, dreams, viewModel)
                if (can.quotas) Quotas(viewModel)
                if (can.visibility) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    for ((value, label) in filters) Chip(label, isSelected = filter == value, onClick = { filter = value })
                }
            }
        },
        footer = {
            Column(Modifier.padding(top = 24.dp)) {
                when {
                    notice != null -> LoadError(notice, viewModel::reload)
                    tiles?.isEmpty() == true -> NoDreams()
                }
                Menu(user, viewModel)
            }
        },
    )
}

@Composable
private fun NoDreams() = Column(
    Modifier.fillMaxWidth().padding(vertical = 32.dp),
    Arrangement.spacedBy(16.dp),
    Alignment.CenterHorizontally,
) {
    val navigator = LocalNavigator.current
    Soft("這裡還沒有夢")
    Button("記下一個夢", { navigator.go(Place.Calendar) })
}

@Composable
private fun Menu(user: User, viewModel: MeViewModel) {
    val navigator = LocalNavigator.current
    val can = LocalCapabilities.current
    var isConfirming by remember { mutableStateOf(false) }
    Rows {
        if (can.social) Row("好友", glyph = Glyph.Friends) { navigator.go(Place.People(Circle.Friends, user.handle)) }
        for ((place, label, glyph) in menu) Row(label, glyph = glyph) { navigator.go(place) }
        if (can.admin && user.role == Role.Admin) Row("管理", glyph = Glyph.Key) { navigator.go(Place.Admin) }
        Row("登出", glyph = Glyph.Open) { if (viewModel.hasWorkAtRisk) isConfirming = true else viewModel.signOut() }
    }
    MessageBox(
        isOpen = isConfirming,
        title = "作品還沒完成",
        message = "現在登出會失去正在製作的作品。",
        confirm = "仍要登出",
        onConfirm = viewModel::signOut,
        onCancel = { isConfirming = false },
    )
}
