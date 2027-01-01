package app.dreamer.account

import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.paging.LoadState
import androidx.paging.compose.collectAsLazyPagingItems
import app.dreamer.data.notice
import app.dreamer.social.PersonRow
import app.dreamer.social.RelationButton
import app.dreamer.social.hasPage
import app.dreamer.ui.Glyph
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.PageEnd
import app.dreamer.ui.Place
import app.dreamer.ui.Rule
import app.dreamer.ui.Spinner
import app.dreamer.ui.Text

@Composable
internal fun BlockedRow(viewModel: SettingsViewModel) = SheetRow("封鎖名單", Glyph.Lock) {
    Soft("你們看不到彼此的夢和留言，也不能互相關注或傳訊息。在夢友封鎖的人只是不會再遇見。")
    BlockedPeople(viewModel)
}

@Composable
private fun BlockedPeople(viewModel: SettingsViewModel) = Column {
    val navigator = LocalNavigator.current
    val people = viewModel.blocked.collectAsLazyPagingItems()
    val refresh = people.loadState.refresh
    when {
        people.itemCount > 0 -> Rule()
        refresh is LoadState.Error -> LoadError(refresh.error.notice, people::retry)
        refresh is LoadState.Loading -> Spinner()
        else -> Text("沒有封鎖任何人")
    }
    for (index in 0 until people.itemCount) {
        val person = people[index] ?: continue
        val open = { navigator.go(Place.Person(person.handle)) }
        PersonRow(person, open.takeIf { hasPage(person.handle) }) {
            RelationButton(person.handle, person.relation, isSmall = true)
        }
    }
    PageEnd(people)
}
