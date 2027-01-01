package app.dreamer.ui

import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.navigation3.runtime.NavKey
import app.dreamer.data.Capabilities
import app.dreamer.data.Circle
import app.dreamer.data.MediaKind
import app.dreamer.data.Shelf
import app.dreamer.data.User
import kotlinx.serialization.Serializable

@Serializable
sealed interface Place : NavKey {
    @Serializable data object Landing : Place
    @Serializable data object Calendar : Place
    @Serializable data object Explore : Place
    @Serializable data class Feed(val dreamId: String? = null, val shelf: Shelf = Shelf(), val kind: MediaKind? = null) : Place
    @Serializable data object Inbox : Place
    @Serializable data object Me : Place
    @Serializable data class Search(val query: String = "") : Place
    @Serializable data object Categories : Place
    @Serializable data object EditProfile : Place
    @Serializable data object Settings : Place
    @Serializable data object Admin : Place
    @Serializable data object About : Place
    @Serializable data object Privacy : Place
    @Serializable data object Terms : Place
    @Serializable data class Dream(val id: String) : Place
    @Serializable data class Person(val handle: String) : Place
    @Serializable data class People(val circle: Circle, val handle: String) : Place
    @Serializable data class Conversation(val handle: String) : Place
    @Serializable data object Matching : Place
    @Serializable data class MatchChat(val code: String) : Place
}

interface Navigator {
    fun go(place: Place)
    fun back()
    fun signIn()
}

val LocalNavigator = staticCompositionLocalOf<Navigator> { error("No navigator") }
val LocalCapabilities = staticCompositionLocalOf { Capabilities.Server }
val LocalUser = compositionLocalOf<User?> { null }
