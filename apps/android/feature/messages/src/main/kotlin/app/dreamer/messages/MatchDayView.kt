package app.dreamer.messages

import androidx.compose.foundation.gestures.snapping.SnapLayoutInfoProvider
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Loaded
import app.dreamer.data.MatchDay
import app.dreamer.data.Stranger
import app.dreamer.engraving.LocalCalm
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.Heading
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalIsWide
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.Look
import app.dreamer.ui.Place
import app.dreamer.ui.Side
import app.dreamer.ui.Skeleton
import app.dreamer.ui.Text
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.round
import kotlin.math.roundToInt
import kotlinx.coroutines.launch

private const val GAP = 24
private const val NARROWEST = 288

@Composable
internal fun MatchDayView(viewModel: MatchViewModel, onChat: (String) -> Unit) {
    val day by viewModel.day.collectAsStateWithLifecycle()
    WhileStarted("day") { viewModel.watchDay() }
    when (val loaded = day) {
        Loaded.Waiting -> Column(acrossPage, Arrangement.spacedBy(20.dp)) {
            repeat(2) { Skeleton(Modifier.fillMaxWidth().height(208.dp)) }
        }
        is Loaded.Failed -> LoadError(loaded.notice, viewModel::retry, acrossPage)
        is Loaded.Ready -> Today(loaded.value, viewModel, onChat)
    }
}

@Composable
private fun Today(day: MatchDay, viewModel: MatchViewModel, onChat: (String) -> Unit) =
    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
        if (day.invitations.isNotEmpty()) Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Heading("想和你聊聊", acrossPage)
            Dim("婉拒時對方不會知道。", acrossPage)
            Strangers(day.invitations, viewModel, onChat)
        }
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Heading("今天的夢友", acrossPage)
            if (day.missingDreams > 0) MissingDreams(day.missingDreams) else {
                if (day.suggestions.isNotEmpty()) Strangers(day.suggestions, viewModel, onChat)
                else Text("今天沒有新的人了。放寬條件或多公開幾個夢，會比較容易遇見。", acrossPage)
                Dim("每天午夜會有新的夢友。", acrossPage)
            }
        }
    }

@Composable
private fun MissingDreams(count: Int) = Column(acrossPage, Arrangement.spacedBy(12.dp)) {
    val navigator = LocalNavigator.current
    Text("再公開 $count 個夢，就會開始找和你相像的人。私人的夢不會用來配對。")
    Button("去寫夢", { navigator.go(Place.Calendar) }, look = Look.Ghost)
}

@Composable
private fun Strangers(strangers: List<Stranger>, viewModel: MatchViewModel, onChat: (String) -> Unit) =
    if (LocalIsWide.current) StrangerGrid(strangers, viewModel, onChat) else StrangerStrip(strangers, viewModel, onChat)

@Composable
private fun StrangerGrid(strangers: List<Stranger>, viewModel: MatchViewModel, onChat: (String) -> Unit) =
    BoxWithConstraints(acrossPage) {
        val columns = columnsIn(maxWidth.value)
        Column(verticalArrangement = Arrangement.spacedBy(GAP.dp)) {
            for (start in strangers.indices step columns) {
                Row(Modifier.height(IntrinsicSize.Max), Arrangement.spacedBy(GAP.dp)) {
                    for (index in start until start + columns) {
                        val stranger = strangers.getOrNull(index)
                        if (stranger == null) Spacer(Modifier.weight(1f)) else key(stranger.code) {
                            StrangerCard(stranger, index, strangers.size, viewModel, Modifier.weight(1f), onChat) {}
                        }
                    }
                }
            }
        }
    }

@Composable
private fun StrangerStrip(strangers: List<Stranger>, viewModel: MatchViewModel, onChat: (String) -> Unit) = BoxWithConstraints {
    val scroll = rememberScrollState()
    val isCalm = LocalCalm.current
    val scope = rememberCoroutineScope()
    val room = maxWidth - Side * 2
    val width = minOf(if (strangers.size > 1) room - 28.dp else room, 352.dp)
    val step = with(LocalDensity.current) { (width + GAP.dp).toPx() }
    val snap = remember(scroll, step) { 
        object : SnapLayoutInfoProvider {
            override fun calculateSnapOffset(velocity: Float) = snapTarget(scroll.value.toFloat(), velocity, step) - scroll.value
        }
    }
    Row(
        modifier = Modifier
            .horizontalScroll(scroll, flingBehavior = rememberSnapFlingBehavior(snap))
            .padding(horizontal = Side)
            .height(IntrinsicSize.Max),
        horizontalArrangement = Arrangement.spacedBy(GAP.dp),
    ) {
        strangers.forEachIndexed { index, stranger ->
            key(stranger.code) {
                StrangerCard(stranger, index, strangers.size, viewModel, Modifier.width(width), onChat) {
                    val next = ((index + 1) * step).roundToInt()
                    if (index < strangers.lastIndex) scope.launch {
                        if (isCalm) scroll.scrollTo(next) else scroll.animateScrollTo(next)
                    }
                }
            }
        }
    }
}

internal fun columnsIn(width: Float) = ((width + GAP) / (NARROWEST + GAP)).toInt().coerceAtLeast(1)

internal fun snapTarget(at: Float, velocity: Float, step: Float) = step * when {
    velocity > 0 -> ceil(at / step)
    velocity < 0 -> floor(at / step)
    else -> round(at / step)
}
