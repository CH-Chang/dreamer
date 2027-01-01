package app.dreamer.data

import java.io.IOException
import kotlinx.serialization.Serializable

@Serializable
internal data class Refusal(
    val message: String = "系統發生錯誤，請稍後再試",
    val reason: String? = null,
    val serverTime: Long? = null,
    val secondStep: SecondStep? = null,
)

class ApiException internal constructor(val status: Int, refusal: Refusal) : IOException(refusal.message) {
    val reason = refusal.reason
    val secondStep = refusal.secondStep
}

val Throwable.notice: String
    get() = when (this) {
        is ApiException -> message!!
        is IOException -> "無法連線，請檢查網路後重試"
        else -> "系統發生錯誤，請稍後再試"
    }
