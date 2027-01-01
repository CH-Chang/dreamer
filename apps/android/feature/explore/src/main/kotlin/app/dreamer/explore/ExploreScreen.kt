package app.dreamer.explore

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Author
import app.dreamer.data.Shelf
import app.dreamer.social.Gallery
import app.dreamer.ui.Avatar
import app.dreamer.ui.Button
import app.dreamer.ui.Chip
import app.dreamer.ui.Dim
import app.dreamer.ui.Empty
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Look
import app.dreamer.ui.PageHead
import app.dreamer.ui.Place
import app.dreamer.ui.ink

@Composable
fun ExploreScreen() {
    val user = LocalUser.current
    val navigator = LocalNavigator.current
    var wantsFollowing by rememberSaveable { mutableStateOf(false) }
    val isFollowing = wantsFollowing && user != null
    val shelf = Shelf(isFollowing = isFollowing)
    Gallery(
        shelf = shelf,
        header = {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                PageHead("探索", note = "別人昨晚留下的標本")
                People(shelf) { navigator.go(Place.Person(it)) }
            }
        },
        filters = {
            if (user != null) Chip("關注中", isSelected = isFollowing, onClick = { wantsFollowing = !isFollowing })
        },
        empty = {
            if (isFollowing) NothingFollowed(user.handle) { wantsFollowing = false }
            else Empty("這裡還沒有夢") { Button("記下我的夢", { navigator.go(Place.Calendar) }) }
        },
    )
}

@Composable
private fun NothingFollowed(handle: String, onShowAll: () -> Unit) {
    val viewModel = hiltViewModel<ExploreViewModel>()
    val following by viewModel.following(handle).collectAsStateWithLifecycle(null)
    Empty(
        if (following == 0) "還沒有關注任何人。在作者的頁面按下關注，他們的夢就會出現在這裡。"
        else "關注的人在這裡還沒有夢",
    ) { Button("看看大家的夢", onShowAll, look = Look.Ghost) }
}

@Composable
private fun People(shelf: Shelf, onOpen: (String) -> Unit) {
    val viewModel = hiltViewModel<ExploreViewModel>()
    val people by viewModel.people(shelf).collectAsStateWithLifecycle(emptyList())
    LazyRow(
        modifier = Modifier.fillMaxWidth().offset(x = (-8).dp).heightIn(min = 84.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        items(people, Author::handle) { person ->
            Column(
                modifier = Modifier
                    .animateItem()
                    .width(64.dp)
                    .ink { onOpen(person.handle) }
                    .padding(start = 4.dp, end = 4.dp, top = 6.dp, bottom = 2.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Avatar(person.avatarUrl, person.handle, 42.dp)
                Dim(person.name, maxLines = 1)
            }
        }
    }
}
