package app.dreamer.data

import java.time.YearMonth
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.filterIsInstance
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update

@Singleton
class DreamRepository @Inject internal constructor(private val api: Api, private val publicDreams: PublicDreams) {
    private val revision = MutableStateFlow(0)

    val changes: Flow<*> = revision

    fun month(month: YearMonth): Flow<Loaded<List<Dream>>> =
        revision.load { api.call("dreams/listMonth", api.argument(month.year), api.argument(month.monthValue)) }

    fun all(): Flow<Loaded<List<Dream>>> = revision.load { api.call("dreams/listAll") }

    fun drawn(): Flow<Map<String, Set<ArtworkKind>>> = revision.load { api.call<List<Artwork>>("artworks/listMine") }
        .filterIsInstance<Loaded.Ready<List<Artwork>>>()
        .map { (artworks) -> artworks.filter(Artwork::isShown).groupBy(Artwork::dreamId, Artwork::kind).mapValues { it.value.toSet() } }

    fun dream(id: String): Flow<Loaded<Dream>> = revision.load { api.call("dreams/get", api.argument(id)) }

    fun history(id: String): Flow<Loaded<List<EditLog>>> = revision.load { api.call("dreams/history", api.argument(id)) }

    suspend fun create(input: DreamInput): Dream = change { api.call("dreams/create", api.argument(input)) }

    suspend fun update(id: String, patch: DreamPatch): Dream =
        change<Dream> { api.call("dreams/update", api.argument(id), api.argument(patch)) }.also(publicDreams::update)

    suspend fun delete(id: String) {
        change { api.run("dreams/delete", api.argument(id)) }
        publicDreams.forget(id)
    }

    fun refresh() = revision.update { it + 1 }

    private suspend fun <T> change(work: suspend () -> T): T = work().also { refresh() }
}
