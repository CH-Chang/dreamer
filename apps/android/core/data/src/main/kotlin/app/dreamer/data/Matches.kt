package app.dreamer.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

const val MIN_MATCH_AGE = 18
const val DAILY_SUGGESTIONS = 10
const val LAST_STAGE = 4

@Serializable
enum class Gender(val label: String) {
    @SerialName("female") Female("女性"),
    @SerialName("male") Male("男性"),
    @SerialName("nonbinary") Nonbinary("非二元"),
    @SerialName("private") Private("不透露"),
}

@Serializable
enum class Likeness(val label: String) {
    @SerialName("strong") Strong("你們的夢很像"),
    @SerialName("clear") Clear("你們的夢相像"),
    @SerialName("some") Some("你們的夢有些相像"),
}

@Serializable
data class MatchProfile(
    val gender: Gender,
    val birthYear: Int,
    val region: String,
    val friends: List<Gender>? = null,
    val romance: List<Gender>? = null,
    val wantedRegions: List<String> = emptyList(),
    val minAge: Int,
    val maxAge: Int? = null,
    val genderChangeableAt: String? = null,
)

@Serializable
data class Stranger(
    val code: String,
    val alias: String,
    val seed: String = "",
    val ageBand: String,
    val region: String? = null,
    val gender: Gender? = null,
    val likeness: Likeness,
    val omens: List<String>,
    val state: String? = null,
) {
    val isInvitation get() = state == null
    val isInvited get() = state == INVITED
}

internal const val INVITED = "invited"

@Serializable
data class MatchDay(
    val suggestions: List<Stranger>,
    val invitations: List<Stranger>,
    val missingDreams: Int,
    val nextAt: String = "",
) {
    internal fun without(code: String) =
        copy(suggestions = suggestions.filter { it.code != code }, invitations = invitations.filter { it.code != code })

    internal fun invited(code: String) =
        copy(suggestions = suggestions.map { if (it.code == code) it.copy(state = INVITED) else it })
}

@Serializable
data class MatchDream(val title: String, val description: String, val date: String)

@Serializable
data class MatchDreams(val mine: MatchDream, val theirs: MatchDream)

@Serializable
data class MatchTraits(val mine: List<String>, val theirs: List<String>, val bio: String = "")

@Serializable
data class MatchChat(
    val code: String,
    val stranger: Stranger,
    val stage: Int,
    val exchanges: Int,
    val nextStageAt: Int? = null,
    val dreams: MatchDreams? = null,
    val traits: MatchTraits? = null,
    val wantsReveal: Boolean,
    val otherWantsReveal: Boolean,
    val handle: String? = null,
    val state: String,
    val closesAt: String? = null,
    val last: Message? = null,
    override val unread: Int,
    override val readUpTo: String? = null,
    @SerialName("updated_at") val updatedAt: String = "",
) : Dated, Meeting {
    override val key get() = code
    override val time get() = updatedAt
    val isOpen get() = state == "open"
    val left get() = (nextStageAt ?: exchanges) - exchanges
    val closed get() = copy(state = "closed")
}
