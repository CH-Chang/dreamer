package app.dreamer.data

import androidx.datastore.core.DataStore
import java.time.LocalDate
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable

@Serializable
data class Draft(
    val description: String = "",
    val kind: DreamKind = DreamKind.Night,
    val tags: List<String> = emptyList(),
    val visibility: Visibility? = null,
)

@Serializable
internal data class SavedDrafts(val drafts: Map<String, Draft> = emptyMap())

@Singleton
class DraftStore @Inject internal constructor(private val saved: DataStore<SavedDrafts>) {
    fun draft(userId: String, date: LocalDate): Flow<Draft> =
        saved.data.map { it.drafts[key(userId, date)] ?: Draft() }.distinctUntilChanged()

    suspend fun change(userId: String, date: LocalDate, change: (Draft) -> Draft) = replace { drafts ->
        val key = key(userId, date)
        drafts + (key to change(drafts[key] ?: Draft()))
    }

    suspend fun drop(userId: String, date: LocalDate) = replace { it - key(userId, date) }

    suspend fun clear(userId: String) = replace { drafts -> drafts.filterKeys { !it.startsWith("$userId|") } }

    private suspend fun replace(change: (Map<String, Draft>) -> Map<String, Draft>) {
        saved.updateData { SavedDrafts(change(it.drafts)) }
    }

    private fun key(userId: String, date: LocalDate) = "$userId|$date"
}
