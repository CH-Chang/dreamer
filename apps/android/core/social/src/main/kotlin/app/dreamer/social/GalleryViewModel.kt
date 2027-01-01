package app.dreamer.social

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Listing
import app.dreamer.data.PublicDreams
import app.dreamer.data.Shelf
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@HiltViewModel(assistedFactory = GalleryViewModel.Factory::class)
internal class GalleryViewModel @AssistedInject constructor(
    private val dreams: PublicDreams,
    @Assisted private val shelf: Shelf,
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(shelf: Shelf): GalleryViewModel
    }

    init {
        dreams.reset(shelf)
    }

    val listing = dreams.listing(shelf).stateIn(viewModelScope, SharingStarted.Eagerly, Listing())

    suspend fun refresh() = dreams.refresh(shelf)

    fun loadMore() {
        viewModelScope.launch { dreams.loadMore(shelf) }
    }
}
