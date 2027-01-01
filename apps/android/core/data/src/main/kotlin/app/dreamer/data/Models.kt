package app.dreamer.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class Visibility {
    @SerialName("public") Public,
    @SerialName("private") Private,
}

@Serializable
enum class DreamKind {
    @SerialName("night") Night,
    @SerialName("nap") Nap,
}

@Serializable
enum class ArtworkKind {
    @SerialName("comic") Comic,
    @SerialName("video") Video,
}

@Serializable
enum class ArtworkStatus {
    @SerialName("generating") Generating,
    @SerialName("done") Done,
    @SerialName("failed") Failed,
    @SerialName("lost") Lost,
}

@Serializable
enum class Role {
    @SerialName("user") User,
    @SerialName("admin") Admin,
}

@Serializable
enum class AiMode {
    @SerialName("system") System,
    @SerialName("custom") Custom,
}

@Serializable
enum class Language(val tag: String, val label: String) {
    @SerialName("zh-TW") Taiwan("zh-TW", "繁體中文"),
    @SerialName("en-US") English("en-US", "English"),
    @SerialName("zh-CN") China("zh-CN", "简体中文"),
}

@Serializable
data class User(
    val id: String,
    val email: String = "",
    val handle: String,
    @SerialName("handle_changed_at") val handleChangedAt: String = "",
    val name: String,
    val bio: String = "",
    @SerialName("avatar_url") val avatarUrl: String,
    @SerialName("default_visibility") val defaultVisibility: Visibility,
    val role: Role = Role.User,
    val language: Language = Language.Taiwan,
    @SerialName("ai_mode") val aiMode: AiMode = AiMode.System,
    @SerialName("custom_gcp_project_id") val customProject: String = "",
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class Author(
    val handle: String,
    val name: String,
    @SerialName("avatar_url") val avatarUrl: String,
)

@Serializable
data class Artwork(
    val id: String,
    @SerialName("dream_id") val dreamId: String = "",
    val kind: ArtworkKind,
    val status: ArtworkStatus,
    val url: String,
    val mode: AiMode = AiMode.System,
    val operation: String = "",
    val model: String = "",
    val options: Map<String, String> = emptyMap(),
    @SerialName("with_character") val withCharacter: Boolean = false,
    @SerialName("is_mine") val isMine: Boolean = false,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
) {
    val isShown get() = status == ArtworkStatus.Done && url.isNotEmpty()
}

@Serializable
data class Dream(
    val id: String,
    val date: String,
    val kind: DreamKind,
    val title: String,
    @SerialName("title_candidates") val titleCandidates: List<String> = emptyList(),
    val description: String,
    val tags: List<String> = emptyList(),
    val visibility: Visibility,
    @SerialName("is_mine") val isMine: Boolean,
    val author: Author? = null,
    val artworks: List<Artwork> = emptyList(),
    @SerialName("comment_count") val commentCount: Int = 0,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
) {
    val cover get() = artworks.firstOrNull(Artwork::isShown)
    val name get() = title.ifBlank { description.take(40) }
}

@Serializable
data class DreamInput(
    val date: String,
    val description: String,
    val kind: DreamKind,
    val tags: List<String>,
    val visibility: Visibility,
    @SerialName("title_candidates") val titleCandidates: List<String>,
)

@Serializable
data class DreamPatch(
    val title: String? = null,
    @SerialName("title_candidates") val titleCandidates: List<String>? = null,
    val description: String? = null,
    val kind: DreamKind? = null,
    val tags: List<String>? = null,
    val visibility: Visibility? = null,
)

@Serializable
data class Change(val from: String, val to: String)

@Serializable
data class EditLog(
    val id: String,
    val changes: Map<String, Change>,
    @SerialName("created_at") val createdAt: String,
)

@Serializable
data class Page<T>(val items: List<T>, val nextCursor: String? = null)

@Serializable
enum class SecondStepMethod {
    @SerialName("totp") Totp,
    @SerialName("passkey") Passkey,
    @SerialName("recovery") Recovery,
}

@Serializable
data class SecondStep(val ticket: String, val methods: List<SecondStepMethod>)

data class Picture(val source: String, val isThumbnail: Boolean = false)

@Serializable
data class Category(val id: String, val name: String, val color: String = "", val icon: String = "")

@Serializable
data class CategoryFields(val name: String, val color: String, val icon: String)

@Serializable
data class Comment(
    val id: String,
    val content: String,
    val author: Author? = null,
    @SerialName("parent_id") val parentId: String? = null,
    @SerialName("is_mine") val isMine: Boolean,
    @SerialName("created_at") val createdAt: String,
    @SerialName("dream_id") val dreamId: String = "",
    val mentions: List<Author> = emptyList(),
)

@Serializable
data class Relation(val follows: Boolean, val followedBy: Boolean, val blocked: Boolean)

@Serializable
data class Profile(
    val handle: String,
    val name: String,
    val bio: String,
    @SerialName("avatar_url") val avatarUrl: String,
    @SerialName("public_dreams") val publicDreams: Int,
    val followers: Int = 0,
    val following: Int = 0,
    val relation: Relation? = null,
)

@Serializable
data class Person(
    val handle: String,
    val name: String,
    val bio: String,
    @SerialName("avatar_url") val avatarUrl: String,
    val follows: Boolean = false,
    val followedBy: Boolean = false,
    val blocked: Boolean = false,
) {
    val relation get() = Relation(follows, followedBy, blocked)
}

@Serializable
data class Report(val type: String, val target: String, val reason: String, val note: String)
