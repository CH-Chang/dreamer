package app.dreamer.people

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.paging.LoadState
import androidx.paging.cachedIn
import androidx.paging.compose.LazyPagingItems
import androidx.paging.compose.collectAsLazyPagingItems
import androidx.paging.compose.itemKey
import app.dreamer.data.Circle
import app.dreamer.data.PeopleRepository
import app.dreamer.data.Person
import app.dreamer.data.notice
import app.dreamer.engraving.Blank
import app.dreamer.social.PersonRow
import app.dreamer.social.RelationButton
import app.dreamer.social.hasPage
import app.dreamer.ui.Button
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.LazyPage
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Look
import app.dreamer.ui.PageEnd
import app.dreamer.ui.PageHead
import app.dreamer.ui.Place
import app.dreamer.ui.Side
import app.dreamer.ui.Skeleton
import app.dreamer.ui.Text
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel

@HiltViewModel(assistedFactory = PeopleViewModel.Factory::class)
internal class PeopleViewModel @AssistedInject constructor(
    @Assisted circle: Circle,
    @Assisted handle: String,
    people: PeopleRepository,
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(circle: Circle, handle: String): PeopleViewModel
    }

    val people = people.circle(circle, handle).cachedIn(viewModelScope)
}

private val Circle.emptyText get() = when (this) {
    Circle.Followers -> "還沒有人關注"
    Circle.Following -> "還沒有關注任何人"
    Circle.Friends -> "還沒有好友"
    Circle.Blocked -> "沒有封鎖任何人"
}

private fun Circle.note(handle: String) = when (this) {
    Circle.Followers, Circle.Following -> "@$handle"
    Circle.Friends -> "互相關注就是好友，這份名單只有你看得到。"
    Circle.Blocked -> "你們看不到彼此的夢和留言，也不能互相關注或傳訊息。在夢友封鎖的人只是不會再遇見。"
}

@Composable
fun PeopleScreen(circle: Circle, handle: String) {
    val viewModel = hiltViewModel<PeopleViewModel, PeopleViewModel.Factory>(key = "$circle $handle") { it.create(circle, handle) }
    val people = viewModel.people.collectAsLazyPagingItems()
    val navigator = LocalNavigator.current
    val isPublic = circle == Circle.Followers || circle == Circle.Following
    LazyPage {
        item("head") {
            PageHead(
                title = circle.title,
                modifier = Modifier.padding(start = Side, end = Side, bottom = 24.dp),
                note = circle.note(handle),
                onBack = navigator::back,
                back = if (isPublic) "回上一頁" else "回我的",
            )
        }
        personRows(people, circle)
    }
}

private fun LazyListScope.personRows(people: LazyPagingItems<Person>, circle: Circle) {
    val refresh = people.loadState.refresh
    when {
        people.itemCount > 0 -> Unit
        refresh is LoadState.Loading -> item("waiting") { RowsWaiting() }
        refresh is LoadState.Error ->
            item("error") { LoadError(refresh.error.notice, people::retry, Modifier.padding(horizontal = Side)) }
        people.loadState.append.endOfPaginationReached -> item("empty") { NoPeople(circle) }
    }
    items(people.itemCount, people.itemKey(Person::handle)) { index ->
        people[index]?.let { PersonItem(it, withMessages = circle == Circle.Friends, Modifier.animateItem()) }
    }
    item("end") { PageEnd(people, Modifier.padding(horizontal = Side)) }
}

@Composable
private fun PersonItem(person: Person, withMessages: Boolean, modifier: Modifier) = Column(modifier.padding(horizontal = Side)) {
    val navigator = LocalNavigator.current
    val open = { navigator.go(Place.Person(person.handle)) }.takeIf { hasPage(person.handle) }
    PersonRow(person, open) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            if (withMessages && !person.blocked) {
                IconButton(Glyph.Comment, "傳訊息給 ${person.name}", { navigator.go(Place.Conversation(person.handle)) })
            }
            if (person.handle != LocalUser.current?.handle && (person.blocked || hasPage(person.handle))) {
                RelationButton(person.handle, person.relation, isSmall = true, name = person.name)
            }
        }
    }
}

@Composable
private fun NoPeople(circle: Circle) = Column(
    modifier = Modifier.padding(horizontal = Side, vertical = 32.dp),
    verticalArrangement = Arrangement.spacedBy(16.dp),
) {
    val navigator = LocalNavigator.current
    if (circle == Circle.Friends) Blank(Modifier.offset(x = (-14).dp))
    Text(circle.emptyText, color = LocalPalette.current.dim)
    if (circle == Circle.Friends) Button("看看別人的夢", { navigator.go(Place.Explore) }, look = Look.Ghost)
}

@Composable
private fun RowsWaiting() = Column(Modifier.fillMaxWidth().padding(horizontal = Side, vertical = 12.dp), Arrangement.spacedBy(16.dp)) {
    repeat(3) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Skeleton(Modifier.size(44.dp).clip(CircleShape))
            Skeleton(Modifier.width(128.dp).height(16.dp))
        }
    }
}
