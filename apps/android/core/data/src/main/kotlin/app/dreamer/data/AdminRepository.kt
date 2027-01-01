package app.dreamer.data

import androidx.paging.PagingData
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

const val SYSTEM_SCOPE = "system"

@Serializable
data class LimitInput(
    val type: ModelKind,
    val scope: String,
    @SerialName("daily_limit") val daily: Int,
    @SerialName("monthly_limit") val monthly: Int,
)

@Serializable
data class Limit(
    val id: String,
    val type: ModelKind,
    val scope: String,
    @SerialName("daily_limit") val daily: Int,
    @SerialName("monthly_limit") val monthly: Int,
)

@Serializable
data class SiteUsage(
    val type: ModelKind,
    val daily: Int,
    val monthly: Int,
    @SerialName("daily_limit") val dailyLimit: Int,
    @SerialName("monthly_limit") val monthlyLimit: Int,
)

@Serializable
private data class SiteLimit(
    @SerialName("daily_limit") val daily: Int,
    @SerialName("monthly_limit") val monthly: Int,
)

@Serializable
data class ReportedFile(val kind: String = "", val name: String = "", val once: Boolean = false)

@Serializable
data class ReportedMessage(val text: String, val attachment: ReportedFile? = null)

@Serializable
data class ReportedComment(val text: String, val dreamId: String)

@Serializable
data class ReportView(
    val id: String,
    val type: String,
    val reason: String,
    val note: String = "",
    val reporter: Author? = null,
    val reported: Author? = null,
    val message: ReportedMessage? = null,
    val comment: ReportedComment? = null,
    @SerialName("created_at") val createdAt: String,
)

@Singleton
class AdminRepository @Inject internal constructor(private val api: Api) {
    private val revision = MutableStateFlow(0)

    fun limits(): Flow<Loaded<List<Limit>>> = revision.load { api.call("rateLimits/list") }

    fun site(): Flow<Loaded<List<SiteUsage>>> = revision.load { api.call("rateLimits/listSite") }

    fun reports(): Flow<PagingData<ReportView>> = pages { api.call("social/reports", api.argument(it)) }

    fun refresh() = revision.update { it + 1 }

    suspend fun save(limits: List<LimitInput>) = change {
        for (limit in limits) api.run("rateLimits/save", api.argument(limit))
    }

    suspend fun delete(id: String) = change { api.run("rateLimits/delete", api.argument(id)) }

    suspend fun saveSite(kind: ModelKind, daily: Int, monthly: Int) = change {
        api.run("rateLimits/saveSite", api.argument(kind), api.argument(SiteLimit(daily, monthly)))
    }

    suspend fun resolve(report: ReportView) = api.run("social/resolveReport", api.argument(report.id))

    private suspend fun change(work: suspend () -> Unit) = try {
        work()
    } finally {
        refresh()
    }
}
