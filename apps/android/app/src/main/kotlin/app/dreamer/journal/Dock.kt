package app.dreamer.journal

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.dreamer.data.Capabilities
import app.dreamer.ui.BakuMark
import app.dreamer.ui.Beat
import app.dreamer.ui.Glyph
import app.dreamer.ui.Icon
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.LocalContentColor
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Place
import app.dreamer.ui.Rolling
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.bouncing
import app.dreamer.ui.ink
import app.dreamer.ui.popping
import app.dreamer.ui.tinted

internal val dockHeight = 60.dp
internal val railWidth = 76.dp

internal class Tab(val place: Place, val label: String, val glyph: Glyph)

private val explore = Tab(Place.Explore, "探索", Glyph.Explore)
private val feed = Tab(Place.Feed(), "夢境", Glyph.Feed)
private val search = Tab(Place.Search(), "搜尋", Glyph.Search)
private val inbox = Tab(Place.Inbox, "訊息", Glyph.Message)
private val calendar = Tab(Place.Calendar, "日曆", Glyph.Calendar)
private val me = Tab(Place.Me, "我的", Glyph.Me)
private val landing = Tab(Place.Landing, "登入", Glyph.Login)

internal fun tabsFor(isSignedIn: Boolean, can: Capabilities) = buildList {
    if (isSignedIn) add(calendar)
    if (can.community) addAll(listOf(explore, feed)) else if (isSignedIn) add(search)
    if (isSignedIn && can.social) add(inbox)
    add(if (isSignedIn) me else landing)
}

@Composable
private fun rememberTabs(isSignedIn: Boolean): List<Tab> {
    val can = LocalCapabilities.current
    return remember(isSignedIn, can) { tabsFor(isSignedIn, can) }
}

private val flame by lazy(LazyThreadSafetyMode.NONE) {
    PathParser().parsePathString("M4.5 13C0 11 1.5 6.5 5 0C6.5 5.5 9 10.5 4.5 13Z").toPath()
}

private fun Tab.holds(place: Place) = when (this.place) {
    Place.Explore -> place == Place.Explore
    is Place.Feed -> place is Place.Feed
    is Place.Search -> place is Place.Search
    Place.Inbox -> place == Place.Inbox || place is Place.Conversation || place == Place.Matching || place is Place.MatchChat
    Place.Me -> place == Place.Me || place == Place.EditProfile
    else -> place == this.place
}

@Composable
internal fun Dock(shown: Place, isSignedIn: Boolean, unread: Int, onGo: (Place) -> Unit, modifier: Modifier = Modifier) {
    val palette = LocalPalette.current
    Box(
        modifier = modifier
            .fillMaxWidth()
            .background(palette.ground)
            .drawBehind { drawRect(palette.line, size = Size(size.width, 1.dp.toPx())) }
            .navigationBarsPadding()
            .padding(horizontal = 8.dp),
        contentAlignment = Alignment.TopCenter,
    ) {
        Row(Modifier.widthIn(max = 420.dp).fillMaxWidth().height(dockHeight)) {
            for (tab in rememberTabs(isSignedIn)) TabView(
                tab = tab,
                isSelected = tab.holds(shown),
                unread = if (tab.place == Place.Inbox) unread else 0,
                modifier = Modifier.weight(1f).fillMaxHeight(),
                lift = -9f,
                onClick = { onGo(tab.place) },
            )
        }
    }
}

@Composable
internal fun Rail(shown: Place, isSignedIn: Boolean, unread: Int, onGo: (Place) -> Unit, modifier: Modifier = Modifier) = Column(
    modifier = modifier.fillMaxHeight().width(railWidth).statusBarsPadding().navigationBarsPadding().padding(vertical = 24.dp),
    verticalArrangement = Arrangement.spacedBy(24.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    Box(
        Modifier
            .ink { onGo(if (isSignedIn) Place.Calendar else Place.Landing) }
            .size(44.dp)
            .semantics { contentDescription = "夢貘" },
        Alignment.Center,
    ) { BakuMark(Modifier.width(40.dp), LocalPalette.current.accent) }
    for (tab in rememberTabs(isSignedIn)) TabView(
        tab = tab,
        isSelected = tab.holds(shown),
        unread = if (tab.place == Place.Inbox) unread else 0,
        modifier = Modifier.size(56.dp, 72.dp),
        lift = -3f,
        onClick = { onGo(tab.place) },
    )
}

@Composable
private fun TabView(tab: Tab, isSelected: Boolean, unread: Int, modifier: Modifier, lift: Float, onClick: () -> Unit) {
    val palette = LocalPalette.current
    val color = if (isSelected) palette.accent else palette.dim
    val shown = tinted(color)
    val rise = animateFloatAsState(if (isSelected) 1f else 0f, popping(), label = "flame")
    Box(modifier.semantics { selected = isSelected }, Alignment.Center) {
        CompositionLocalProvider(LocalContentColor provides color) {
            Column(
                modifier = Modifier.ink(null, role = Role.Tab, depth = 0.92f, onClick = onClick).sizeIn(minWidth = 56.dp, minHeight = 56.dp),
                verticalArrangement = Arrangement.spacedBy(1.dp, Alignment.CenterVertically),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Icon(tab.glyph, shown, Modifier.bouncing(isSelected).graphicsLayer {
                    scaleX = 1 + 0.1f * rise.value
                    scaleY = scaleX
                })
                Text(tab.label, shown, style = Type.small.copy(lineHeight = 18.sp))
            }
        }
        Canvas(
            Modifier.align(Alignment.TopCenter).offset(y = lift.dp).size(9.dp, 13.dp).graphicsLayer {
                alpha = rise.value.coerceIn(0f, 1f)
                scaleY = rise.value
                transformOrigin = TransformOrigin(0.5f, 1f)
            },
        ) { scale(size.width / 9, Offset.Zero) { drawPath(flame, palette.leaf) } }
        Badge(unread)
    }
}

@Composable
private fun BoxScope.Badge(unread: Int) {
    val palette = LocalPalette.current
    var last by remember { mutableIntStateOf(unread) }
    if (unread > 0) last = unread
    AnimatedVisibility(
        visible = unread > 0,
        modifier = Modifier.align(Alignment.TopCenter).offset(15.dp, 3.dp),
        enter = fadeIn(tween(Beat.SHORT)) + scaleIn(popping()),
        exit = fadeOut(tween(Beat.QUICK)) + scaleOut(tween(Beat.SHORT)),
    ) {
        Box(
            modifier = Modifier
                .background(palette.accent, RoundedCornerShape(9.dp))
                .sizeIn(minWidth = 18.dp, minHeight = 18.dp)
                .padding(horizontal = 4.dp)
                .semantics { contentDescription = "$last 個未讀的對話" },
            contentAlignment = Alignment.Center,
        ) {
            Rolling(last.coerceAtMost(100)) { count ->
                Text(if (count > 99) "99+" else "$count", style = Type.strong.copy(fontSize = 11.sp, lineHeight = 14.sp), color = palette.onAccent)
            }
        }
    }
}
