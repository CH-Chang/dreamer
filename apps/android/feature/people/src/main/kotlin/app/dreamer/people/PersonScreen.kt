package app.dreamer.people

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Loaded
import app.dreamer.data.Profile
import app.dreamer.data.Shelf
import app.dreamer.engraving.Blank
import app.dreamer.social.Gallery
import app.dreamer.ui.BackButton
import app.dreamer.ui.Button
import app.dreamer.ui.Heading
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Page
import app.dreamer.ui.Place
import app.dreamer.ui.Side
import app.dreamer.ui.Skeleton
import app.dreamer.ui.Text
import app.dreamer.ui.Type

@Composable
fun PersonScreen(handle: String) {
    val viewModel = hiltViewModel<PersonViewModel, PersonViewModel.Factory>(key = "person $handle") { it.create(handle) }
    val loaded by viewModel.profile.collectAsStateWithLifecycle()
    when (val shown = loaded) {
        Loaded.Waiting -> PersonWaiting()
        is Loaded.Failed -> Box(Modifier.fillMaxSize().padding(horizontal = Side), Alignment.Center) {
            LoadError(shown.notice, viewModel::retry)
        }
        is Loaded.Ready -> shown.value?.let { PersonContent(it) } ?: NobodyFound()
    }
}

@Composable
private fun PersonContent(profile: Profile) {
    val dim = LocalPalette.current.dim
    if (profile.relation?.blocked == true) return Page {
        PersonHead(profile)
        Text("你封鎖了這個人，看不到彼此的夢和留言。", color = dim)
    }
    Gallery(
        shelf = Shelf(handle = profile.handle),
        empty = { Text("還沒有公開的夢", color = dim) },
        header = { PersonHead(profile) },
    )
}

@Composable
private fun PersonWaiting() = Page {
    val navigator = LocalNavigator.current
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        BackButton(navigator::back, "回上一頁")
        Skeleton(Modifier.width(256.dp).height(176.dp))
    }
}

@Composable
private fun NobodyFound() = Column(
    modifier = Modifier.fillMaxSize().padding(Side),
    verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    val navigator = LocalNavigator.current
    Blank()
    Heading("找不到這位作夢的人", style = Type.title)
    Button("回到探索", { navigator.go(Place.Explore) }, look = Look.Ghost)
}
