package app.dreamer.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class AttachmentKind(val label: String, val limit: Long) {
    @SerialName("image") Image("圖片", 20L shl 20),
    @SerialName("video") Video("影片", 100L shl 20),
    @SerialName("audio") Audio("音訊", 25L shl 20),
}

@Serializable
enum class OnceState {
    @SerialName("waiting") Waiting,
    @SerialName("opened") Opened,
    @SerialName("expired") Expired,
}

@Serializable
data class Attachment(
    val kind: AttachmentKind,
    val url: String = "",
    val name: String = "",
    val size: Long = 0,
    val width: Int? = null,
    val height: Int? = null,
    val seconds: Double? = null,
    val once: OnceState? = null,
)

@Serializable
data class NewAttachment(
    val kind: AttachmentKind,
    val url: String,
    val name: String,
    val size: Long,
    val width: Int? = null,
    val height: Int? = null,
    val seconds: Int? = null,
    val once: Boolean? = null,
)

@Serializable
data class Message(
    val id: String,
    val clientId: String = "",
    val text: String,
    val attachment: Attachment? = null,
    @SerialName("is_mine") val isMine: Boolean,
    @SerialName("created_at") val createdAt: String,
) : Dated {
    override val key get() = id
    override val time get() = createdAt
}

fun Listed<Message>.opened(id: String, state: OnceState) = copy(
    items = items.map { if (it.id == id) it.copy(attachment = it.attachment?.copy(once = state)) else it },
)
