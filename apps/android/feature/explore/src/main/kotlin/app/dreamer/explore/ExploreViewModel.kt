package app.dreamer.explore

import androidx.lifecycle.ViewModel
import app.dreamer.data.Author
import app.dreamer.data.Loaded
import app.dreamer.data.PeopleRepository
import app.dreamer.data.PublicDreams
import app.dreamer.data.Shelf
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map

private const val MOST_PEOPLE = 12

@HiltViewModel
internal class ExploreViewModel @Inject constructor(
    private val dreams: PublicDreams,
    private val repository: PeopleRepository,
) : ViewModel() {
    private val people = HashMap<Shelf, Flow<List<Author>>>()
    private val following = HashMap<String, Flow<Int?>>()

    fun people(shelf: Shelf) = people.getOrPut(shelf) {
        dreams.listing(shelf)
            .map { listing -> listing.dreams.asSequence().mapNotNull { it.author }.distinctBy(Author::handle).take(MOST_PEOPLE).toList() }
            .distinctUntilChanged()
    }

    fun following(handle: String) = following.getOrPut(handle) {
        repository.profile(handle).map { (it as? Loaded.Ready)?.value?.following }
    }
}
