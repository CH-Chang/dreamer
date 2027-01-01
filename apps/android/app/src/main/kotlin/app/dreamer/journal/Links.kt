package app.dreamer.journal

import android.net.Uri
import app.dreamer.data.Circle
import app.dreamer.ui.Place

internal fun placeOf(link: Uri): Place? = placeOf(link.pathSegments, link::getQueryParameter)

internal fun placeOf(path: List<String>, parameter: (String) -> String?): Place? {
    val first = path.firstOrNull() ?: return null
    val second = path.getOrNull(1)
    if (first.startsWith("@")) {
        val handle = first.drop(1)
        return when (second) {
            null -> Place.Person(handle)
            "followers" -> Place.People(Circle.Followers, handle)
            "following" -> Place.People(Circle.Following, handle)
            else -> null
        }
    }
    return when (first) {
        "dream" -> second?.let(Place::Dream)
        "feed" -> Place.Feed(parameter("dream"))
        "explore" -> Place.Explore
        "calendar" -> Place.Calendar
        "search" -> Place.Search(parameter("q").orEmpty())
        "categories" -> Place.Categories
        "settings" -> Place.Settings
        "admin" -> Place.Admin
        "about" -> Place.About
        "privacy" -> Place.Privacy
        "terms" -> Place.Terms
        "me" -> when (second) {
            "edit" -> Place.EditProfile
            "friends" -> Place.People(Circle.Friends, "")
            else -> Place.Me
        }
        "messages" -> when (second) {
            null -> Place.Inbox
            "dream-friends" -> path.getOrNull(2)?.let(Place::MatchChat) ?: Place.Matching
            else -> Place.Conversation(second)
        }
        else -> null
    }
}
