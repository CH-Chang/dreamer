package app.dreamer.people

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Loaded
import app.dreamer.data.PeopleRepository
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.stateIn

@HiltViewModel(assistedFactory = PersonViewModel.Factory::class)
internal class PersonViewModel @AssistedInject constructor(
    @Assisted handle: String,
    private val people: PeopleRepository,
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(handle: String): PersonViewModel
    }

    val profile = people.profile(handle).stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)

    fun retry() = people.refresh()
}
