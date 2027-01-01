package app.dreamer.journal

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberNavBackStack
import app.dreamer.data.Capabilities
import app.dreamer.data.Circle
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.Navigator
import app.dreamer.ui.Place

internal val Place.isTab
    get() = when (this) {
        Place.Landing, Place.Calendar, Place.Explore, Place.Inbox, Place.Me -> true
        is Place.Search -> true
        is Place.Feed -> dreamId == null
        else -> false
    }

internal val Place.needsAccount
    get() = when (this) {
        Place.Landing, Place.Explore, Place.About, Place.Privacy, Place.Terms -> false
        is Place.Feed, is Place.Dream, is Place.Person -> false
        is Place.People -> circle == Circle.Friends || circle == Circle.Blocked
        else -> true
    }

internal fun Capabilities.allow(place: Place) = when (place) {
    Place.Explore, is Place.Feed, is Place.Person, is Place.People -> community
    Place.Inbox, Place.Matching, is Place.Conversation, is Place.MatchChat -> social
    Place.Admin -> admin
    else -> true
}

internal class Trail(
    val stack: MutableList<NavKey>,
    isSignedIn: Boolean,
    private val capabilities: Capabilities = Capabilities.Server,
) : Navigator {
    private var isSignedIn by mutableStateOf(isSignedIn)
    private var destination: Place? = null

    var isLeaving by mutableStateOf(false)

    val top get() = stack.last() as Place

    private val Place.isLocked get() = needsAccount || this is Place.Dream && !capabilities.community

    private val home get() = if (isSignedIn) Place.Calendar else Place.Landing

    override fun go(place: Place) {
        if (place == top) return
        if (!capabilities.allow(place)) return restart(home)
        if (place.isLocked && !isSignedIn) {
            destination = place
            return restart(Place.Landing)
        }
        if (place.isTab) restart(place) else stack.add(place)
    }

    override fun back() {
        when {
            stack.size > 1 -> stack.removeAt(stack.lastIndex)
            top == home -> isLeaving = true
            else -> restart(home)
        }
    }

    override fun signIn() {
        if (top != Place.Landing) destination = top
        restart(Place.Landing)
    }

    fun settle(isSignedIn: Boolean, hasExpired: Boolean) {
        this.isSignedIn = isSignedIn
        if (isSignedIn) {
            if (top != Place.Landing) return
            restart(destination ?: Place.Calendar)
            destination = null
        } else if (stack.any { (it as Place).isLocked }) {
            if (hasExpired) destination = top
            restart(Place.Landing)
        }
    }

    private fun restart(place: Place) {
        stack.add(place)
        while (stack.size > 1) stack.removeAt(0)
    }
}

@Composable
internal fun rememberTrail(isSignedIn: Boolean): Trail {
    val stack: NavBackStack<NavKey> = rememberNavBackStack(if (isSignedIn) Place.Calendar else Place.Landing)
    val capabilities = LocalCapabilities.current
    return remember(stack) { Trail(stack, isSignedIn, capabilities) }
}
