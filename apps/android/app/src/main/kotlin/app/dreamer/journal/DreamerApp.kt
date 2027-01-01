package app.dreamer.journal

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionLayout
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.LocalNavAnimatedContentScope
import androidx.navigation3.ui.NavDisplay
import androidx.navigationevent.NavigationEvent
import app.dreamer.account.AboutScreen
import app.dreamer.account.AdminScreen
import app.dreamer.account.AppUpdate
import app.dreamer.account.EditProfileScreen
import app.dreamer.account.GoogleConsent
import app.dreamer.account.LandingScreen
import app.dreamer.account.MeScreen
import app.dreamer.account.PrivacyScreen
import app.dreamer.account.SessionNotice
import app.dreamer.account.SettingsScreen
import app.dreamer.account.TermsScreen
import app.dreamer.data.User
import app.dreamer.diary.CalendarScreen
import app.dreamer.diary.CategoriesScreen
import app.dreamer.diary.SearchScreen
import app.dreamer.dream.CommentsSheet
import app.dreamer.dream.DreamScreen
import app.dreamer.dream.VideoNews
import app.dreamer.engraving.LocalCalm
import app.dreamer.explore.ExploreScreen
import app.dreamer.explore.FeedScreen
import app.dreamer.messages.ConversationScreen
import app.dreamer.messages.InboxScreen
import app.dreamer.messages.MatchChatScreen
import app.dreamer.messages.MatchSettings
import app.dreamer.messages.MatchingScreen
import app.dreamer.messages.ScreenGuard
import app.dreamer.people.PeopleScreen
import app.dreamer.people.PersonScreen
import app.dreamer.ui.Actions
import app.dreamer.ui.Beat
import app.dreamer.ui.Button
import app.dreamer.ui.Guard
import app.dreamer.ui.GuardedNavigator
import app.dreamer.ui.LocalDock
import app.dreamer.ui.LocalGuard
import app.dreamer.ui.LocalIsWide
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPlaceScope
import app.dreamer.ui.LocalSharedScope
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Look
import app.dreamer.ui.Place
import app.dreamer.ui.Sheet
import app.dreamer.ui.Swift
import app.dreamer.ui.Tide

private const val SHIFT = 0.1f
private const val SHRUNK = 0.92f

private fun turn() = fadeIn(tween(Beat.LONG, easing = Tide)) togetherWith fadeOut(tween(Beat.SHORT))

private fun deeper() = (slideInHorizontally(tween(Beat.LONG, easing = Swift)) { (it * SHIFT).toInt() } + fadeIn(tween(Beat.MEDIUM))) togetherWith
    (slideOutHorizontally(tween(Beat.LONG, easing = Swift)) { -(it * SHIFT / 2).toInt() } + fadeOut(tween(Beat.SHORT)))

private fun shallower() = (slideInHorizontally(tween(Beat.LONG, easing = Swift)) { -(it * SHIFT / 2).toInt() } + fadeIn(tween(Beat.MEDIUM))) togetherWith
    (slideOutHorizontally(tween(Beat.LONG, easing = Swift)) { (it * SHIFT).toInt() } + fadeOut(tween(Beat.SHORT)))

private fun following(edge: Int): ContentTransform {
    val way = if (edge == NavigationEvent.EDGE_RIGHT) -1 else 1
    val enter = fadeIn(tween(Beat.MEDIUM, Beat.QUICK)) + scaleIn(tween(Beat.LONG), 1 - (1 - SHRUNK) / 2)
    val exit = scaleOut(tween(Beat.LONG), SHRUNK) + slideOutHorizontally(tween(Beat.LONG)) { (it * SHIFT).toInt() * way } +
        fadeOut(tween(Beat.MEDIUM, Beat.TOUCH))
    return enter togetherWith exit
}

@Composable
@OptIn(ExperimentalLayoutApi::class)
internal fun DreamerApp(user: User?, hasExpired: Boolean, unread: Int, link: Place?, onLinkOpened: () -> Unit) {
    val trail = rememberTrail(user != null)
    val guard = remember { Guard() }
    val navigator = remember(trail, guard) { GuardedNavigator(trail, guard) }
    val isWide = LocalIsWide.current
    val isTyping = WindowInsets.isImeVisible
    val hasDock = trail.top != Place.Landing && !isWide && !isTyping
    val navigationBar = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()

    LaunchedEffect(user?.id, hasExpired) { trail.settle(user != null, hasExpired) }
    LaunchedEffect(link) {
        if (link == null) return@LaunchedEffect
        navigator.go(link)
        onLinkOpened()
    }

    CompositionLocalProvider(
        LocalUser provides user,
        LocalNavigator provides navigator,
        LocalGuard provides guard,
        LocalDock provides if (hasDock) dockHeight + navigationBar else if (isTyping) 0.dp else navigationBar,
    ) {
        Leaving(trail)
        Box(Modifier.fillMaxSize()) {
            val hasRail = isWide && trail.top != Place.Landing
            Places(trail, Modifier.padding(end = if (hasRail) railWidth else 0.dp))
            AnimatedVisibility(
                visible = hasDock,
                modifier = Modifier.align(Alignment.BottomCenter),
                enter = slideInVertically(tween(Beat.MEDIUM, easing = Tide)) { it } + fadeIn(tween(Beat.SHORT)),
                exit = if (isTyping) ExitTransition.None else slideOutVertically(tween(Beat.SHORT)) { it } + fadeOut(tween(Beat.SHORT)),
            ) { Dock(trail.top, user != null, unread, navigator::go) }
            if (hasRail) Rail(trail.top, user != null, unread, navigator::go, Modifier.align(Alignment.CenterEnd))
            SessionNotice()
            if (user != null) VideoNews(trail.top)
            GoogleConsent()
            ScreenGuard()
            AppUpdate()
        }
    }
}

@Composable
private fun Leaving(trail: Trail) {
    val activity = LocalActivity.current
    BackHandler(trail.stack.size == 1) { trail.back() }
    Sheet(trail.isLeaving, { trail.isLeaving = false }, "要離開夢貘嗎？", isAlert = true) {
        Actions {
            Button("留下", { trail.isLeaving = false }, look = Look.Ghost)
            Button("離開", { activity?.finish() })
        }
    }
}

@Composable
@OptIn(ExperimentalSharedTransitionApi::class)
private fun Places(trail: Trail, modifier: Modifier) = SharedTransitionLayout(modifier) {
    val isCalm = LocalCalm.current
    CompositionLocalProvider(LocalSharedScope provides this) {
        NavDisplay(
            backStack = trail.stack,
            onBack = trail::back,
            entryDecorators = listOf(
                rememberSaveableStateHolderNavEntryDecorator(),
                rememberViewModelStoreNavEntryDecorator(),
            ),
            transitionSpec = { if (isCalm || targetState.previousEntries.isEmpty()) turn() else deeper() },
            popTransitionSpec = { if (isCalm) turn() else shallower() },
            predictivePopTransitionSpec = { edge -> if (isCalm) turn() else following(edge) },
            entryProvider = entryProvider { places() },
        )
    }
}

private inline fun <reified T : Place> EntryProviderScope<NavKey>.place(crossinline content: @Composable (T) -> Unit) =
    entry<T> { CompositionLocalProvider(LocalPlaceScope provides LocalNavAnimatedContentScope.current) { content(it) } }

private fun EntryProviderScope<NavKey>.places() {
    place<Place.Landing> { LandingScreen() }
    place<Place.Calendar> { CalendarScreen() }
    place<Place.Explore> { ExploreScreen() }
    place<Place.Feed> { FeedScreen(it) { dreamId, onClose -> CommentsSheet(dreamId, onClose) } }
    place<Place.Inbox> { InboxScreen() }
    place<Place.Me> { MeScreen() }
    place<Place.Search> { SearchScreen(it.query) }
    place<Place.Categories> { CategoriesScreen() }
    place<Place.EditProfile> { EditProfileScreen() }
    place<Place.Settings> { SettingsScreen(matching = { MatchSettings() }) }
    place<Place.Admin> { AdminScreen() }
    place<Place.About> { AboutScreen() }
    place<Place.Privacy> { PrivacyScreen() }
    place<Place.Terms> { TermsScreen() }
    place<Place.Dream> { DreamScreen(it.id) }
    place<Place.Person> { PersonScreen(it.handle) }
    place<Place.People> { PeopleScreen(it.circle, it.handle) }
    place<Place.Conversation> { ConversationScreen(it.handle) }
    place<Place.Matching> { MatchingScreen() }
    place<Place.MatchChat> { MatchChatScreen(it.code) }
}
