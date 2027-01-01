package app.dreamer.messages

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Action
import app.dreamer.data.MatchChat
import app.dreamer.data.MatchProfile
import app.dreamer.data.MatchRepository
import app.dreamer.data.Stranger
import app.dreamer.data.Talks
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject

@HiltViewModel
internal class MatchViewModel @Inject constructor(
    private val matches: MatchRepository,
    private val talks: Talks,
) : ViewModel() {
    val profile = matches.profile
    val day = matches.day
    val chats = matches.chats

    fun action() = Action(viewModelScope)

    fun retry() = matches.refresh()

    suspend fun watchProfile() = matches.watchProfile()

    suspend fun watchDay() = matches.watchDay()

    suspend fun watchChats() = matches.watchChats()

    suspend fun join(profile: MatchProfile) = matches.join(profile)

    suspend fun leave() = matches.leave()

    suspend fun agree(stranger: Stranger): MatchChat? {
        val chat = if (stranger.isInvitation) matches.accept(stranger.code) else matches.invite(stranger.code)
        return chat?.also(talks::meet)
    }

    suspend fun refuse(stranger: Stranger) =
        if (stranger.isInvitation) matches.decline(stranger.code) else matches.skip(stranger.code)
}
