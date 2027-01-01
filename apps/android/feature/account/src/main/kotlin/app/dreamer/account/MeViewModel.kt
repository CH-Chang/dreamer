package app.dreamer.account

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.AccountRepository
import app.dreamer.data.Artwork
import app.dreamer.data.ArtworkKind
import app.dreamer.data.ArtworkRepository
import app.dreamer.data.ArtworkStudio
import app.dreamer.data.Dream
import app.dreamer.data.DreamRepository
import app.dreamer.data.Generation
import app.dreamer.data.GenerationPhase
import app.dreamer.data.Loaded
import app.dreamer.data.PeopleRepository
import app.dreamer.data.Profile
import app.dreamer.data.ServerAddress
import app.dreamer.data.follow
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

internal val Generation.isAtRisk
    get() = when (phase) {
        GenerationPhase.Failed -> false
        GenerationPhase.Working -> artwork.kind != ArtworkKind.Video || artwork.operation.isEmpty()
        else -> true
    }

internal fun covered(dreams: List<Dream>, artworks: List<Artwork>): List<Dream> {
    val shown = artworks.filter(Artwork::isShown).groupBy(Artwork::dreamId)
    return dreams.map { it.copy(artworks = shown[it.id].orEmpty()) }
}

@HiltViewModel
@OptIn(ExperimentalCoroutinesApi::class)
internal class MeViewModel @Inject constructor(
    private val account: AccountRepository,
    private val dreams: DreamRepository,
    private val artworks: ArtworkRepository,
    private val studio: ArtworkStudio,
    private val address: ServerAddress,
    people: PeopleRepository,
) : ViewModel() {
    val gallery = combine(dreams.all(), artworks.mine()) { all, mine ->
        if (all is Loaded.Ready) Loaded.Ready(covered(all.value, (mine as? Loaded.Ready)?.value.orEmpty())) else all
    }.flowOn(Dispatchers.Default).kept(Loaded.Waiting)

    val profile: Flow<Profile?> = account.user.mapNotNull { it?.handle }.distinctUntilChanged()
        .follow(people::profile)
        .map { (it as? Loaded.Ready)?.value }
        .kept(null)

    val comics = artworks.usage(ArtworkKind.Comic).kept(Loaded.Waiting)
    val videos = artworks.usage(ArtworkKind.Video).kept(Loaded.Waiting)

    val hasWorkAtRisk get() = studio.generations.value.values.any(Generation::isAtRisk)

    fun pageOf(handle: String) = address.page("@$handle")

    fun reload() = dreams.refresh()

    fun reloadUsage() = artworks.refresh()

    fun signOut() {
        viewModelScope.launch { account.signOut() }
    }

    private fun <T> Flow<T>.kept(initial: T) = stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), initial)
}
