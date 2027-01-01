package app.dreamer.explore

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Category
import app.dreamer.data.CategoryRepository
import app.dreamer.data.Dream
import app.dreamer.data.Listing
import app.dreamer.data.Loaded
import app.dreamer.data.PublicDreams
import app.dreamer.data.Shelf
import app.dreamer.data.ServerAddress
import app.dreamer.data.isOf
import app.dreamer.social.Ad
import app.dreamer.social.adSource
import app.dreamer.social.allowsAds
import app.dreamer.social.feedRhythm
import app.dreamer.social.weave
import app.dreamer.ui.Place
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

internal sealed interface Slide {
    val id: String

    data class OfDream(val dream: Dream) : Slide {
        override val id get() = dream.id
    }

    data class OfAd(override val id: String, val ad: Ad) : Slide
}

internal data class Feed(
    val slides: List<Slide> = emptyList(),
    val isLoading: Boolean = false,
    val isEnded: Boolean = false,
    val notice: String? = null,
) {
    val needsMore get() = !isLoading && !isEnded && notice == null
}

@HiltViewModel(assistedFactory = FeedViewModel.Factory::class)
internal class FeedViewModel @AssistedInject constructor(
    private val dreams: PublicDreams,
    private val categories: CategoryRepository,
    private val address: ServerAddress,
    @Assisted private val place: Place.Feed,
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(place: Place.Feed): FeedViewModel
    }

    init {
        if (place.dreamId == null) dreams.reset(place.shelf)
    }

    val feed = dreams.listing(place.shelf).map(::feedOf)
        .stateIn(viewModelScope, SharingStarted.Eagerly, feedOf(dreams.now(place.shelf)))

    fun loadMore() {
        viewModelScope.launch { dreams.loadMore(place.shelf) }
    }

    fun categories(handle: String?): Flow<List<Category>> =
        categories.categories(handle).map { (it as? Loaded.Ready)?.value.orEmpty() }

    fun linkTo(dream: Dream) = address.page("dream", dream.id)

    private fun feedOf(listing: Listing) = Feed(
        slides = slidesOf(listing.dreams.filter { it.isOf(place.kind) }, place.shelf),
        isLoading = listing.isLoading,
        isEnded = listing.isEnded,
        notice = listing.notice,
    )
}

private fun slidesOf(dreams: List<Dream>, shelf: Shelf): List<Slide> =
    if (!shelf.allowsAds) dreams.map(Slide::OfDream)
    else dreams.weave(feedRhythm, adSource::feed, Slide::OfDream) { slot, ad -> Slide.OfAd("ad $slot", ad) }
