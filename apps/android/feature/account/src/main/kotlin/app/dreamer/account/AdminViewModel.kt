package app.dreamer.account

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.paging.cachedIn
import androidx.paging.filter
import app.dreamer.data.AdminRepository
import app.dreamer.data.ApiException
import app.dreamer.data.ArtworkRepository
import app.dreamer.data.LimitInput
import app.dreamer.data.Loaded
import app.dreamer.data.ModelChoice
import app.dreamer.data.ModelKind
import app.dreamer.data.ModelRepository
import app.dreamer.data.ReportView
import app.dreamer.data.load
import app.dreamer.data.noticeOf
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update

private const val NOT_FOUND = 404

@HiltViewModel
internal class AdminViewModel @Inject constructor(
    private val admin: AdminRepository,
    private val modelRepository: ModelRepository,
    private val artworks: ArtworkRepository,
) : ViewModel() {
    private val revision = MutableStateFlow(0)
    private val resolved = MutableStateFlow(emptySet<String>())

    val limits = admin.limits().kept()
    val site = admin.site().kept()
    val models = revision.load { modelRepository.list() }.kept()
    val reports = admin.reports().cachedIn(viewModelScope)
        .combine(resolved) { page, done -> page.filter { it.id !in done } }

    fun reload() = admin.refresh()

    fun reloadModels() = revision.update { it + 1 }

    suspend fun resolve(report: ReportView) {
        resolved.update { it + report.id }
        try {
            admin.resolve(report)
        } catch (error: Exception) {
            resolved.update { it - report.id }
            throw error
        }
    }

    suspend fun saveDefaults(limits: List<LimitInput>) {
        admin.save(limits)
        artworks.refresh()
    }

    suspend fun savePersonal(kind: ModelKind, handle: String, amounts: Amounts) {
        val scope = normalizeHandle(handle)
        if (!isHandle(scope)) throw unknown(scope)
        try {
            saveDefaults(listOf(LimitInput(kind, scope, amounts.daily, amounts.monthly)))
        } catch (error: ApiException) {
            throw if (error.status == NOT_FOUND) unknown(scope) else error
        }
    }

    suspend fun remove(id: String) {
        admin.delete(id)
        artworks.refresh()
    }

    suspend fun saveSite(changes: Map<ModelKind, Amounts>) {
        for ((kind, amounts) in changes) admin.saveSite(kind, amounts.daily, amounts.monthly)
    }

    suspend fun saveModels(changes: Map<ModelKind, ModelChoice>) {
        try {
            for ((kind, choice) in changes) modelRepository.save(kind, choice)
        } finally {
            reloadModels()
        }
    }

    private fun unknown(handle: String) = noticeOf("找不到 @$handle")

    private fun <T> Flow<Loaded<T>>.kept() =
        stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)
}
