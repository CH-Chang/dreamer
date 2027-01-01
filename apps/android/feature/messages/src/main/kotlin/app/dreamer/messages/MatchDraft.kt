package app.dreamer.messages

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.dreamer.data.Gender
import app.dreamer.data.MIN_MATCH_AGE
import app.dreamer.data.MatchProfile
import java.time.Instant

@Stable
internal class MatchDraft(former: MatchProfile? = null) {
    var gender by mutableStateOf(former?.gender)
    var region by mutableStateOf(former?.region.orEmpty())
    var friends: List<Gender>? by mutableStateOf(if (former == null) emptyList() else former.friends)
    var romance: List<Gender>? by mutableStateOf(former?.romance)
    var wantedRegions by mutableStateOf(former?.wantedRegions.orEmpty())
    val birthYear = TextFieldState(former?.birthYear?.toString().orEmpty())
    val minAge = TextFieldState((former?.minAge ?: MIN_MATCH_AGE).toString())
    val maxAge = TextFieldState(former?.maxAge?.toString().orEmpty())

    val hasWish get() = friends != null || romance != null

    val profile: MatchProfile?
        get() {
            val year = birthYear.number?.takeIf { birthYear.text.length == 4 } ?: return null
            val oldest = maxAge.number
            if (!hasWish || region.isEmpty() || oldest == null && maxAge.text.isNotEmpty()) return null
            return MatchProfile(
                gender = gender ?: return null,
                birthYear = year,
                region = region,
                friends = friends,
                romance = romance,
                wantedRegions = wantedRegions,
                minAge = minAge.number ?: return null,
                maxAge = oldest,
            )
        }

    fun saved(): List<Any?> = listOf(
        gender,
        region,
        friends?.let(::ArrayList),
        romance?.let(::ArrayList),
        ArrayList(wantedRegions),
        birthYear.text.toString(),
        minAge.text.toString(),
        maxAge.text.toString(),
    )

    @Suppress("UNCHECKED_CAST")
    fun restore(saved: List<Any?>) {
        gender = saved[0] as Gender?
        region = saved[1] as String
        friends = saved[2] as List<Gender>?
        romance = saved[3] as List<Gender>?
        wantedRegions = saved[4] as List<String>
        birthYear.setTextAndPlaceCursorAtEnd(saved[5] as String)
        minAge.setTextAndPlaceCursorAtEnd(saved[6] as String)
        maxAge.setTextAndPlaceCursorAtEnd(saved[7] as String)
    }
}

private val TextFieldState.number get() = text.toString().takeIf { digits -> digits.all { it in '0'..'9' } }?.toIntOrNull()

internal fun MatchProfile.isGenderLocked(now: Instant = Instant.now()) =
    genderChangeableAt?.let { Instant.parse(it) > now } == true

internal fun <T> List<T>.toggled(value: T) = if (value in this) this - value else this + value
