package app.dreamer.messages

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Stranger
import app.dreamer.engraving.LocalCalm
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Heading
import app.dreamer.ui.LocalIsWide
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Omen
import app.dreamer.ui.Rule
import app.dreamer.ui.Text
import app.dreamer.ui.Tide

private const val TURN_MS = 90_000

@Composable
internal fun StrangerCard(
    stranger: Stranger,
    index: Int,
    count: Int,
    viewModel: MatchViewModel,
    modifier: Modifier = Modifier,
    onChat: (String) -> Unit,
    onInvited: () -> Unit,
) = Column(modifier.fillMaxHeight().risen(index), Arrangement.spacedBy(16.dp)) {
    val palette = LocalPalette.current
    Rule()
    Row(Modifier.padding(top = 8.dp), Arrangement.spacedBy(16.dp)) {
        TurningSeal(stranger.seed)
        Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Heading(stranger.alias, Modifier.weight(1f).alignByBaseline())
                if (count > 1) Dim("${index + 1} / $count", Modifier.alignByBaseline())
            }
            Text(stranger.likeness.label, color = palette.accent)
            Facts(stranger)
        }
    }
    Box(Modifier.weight(1f)) { Omens("都夢見過", stranger.omens) }
    if (stranger.isInvited) {
        Text("已邀請，等對方回應", Modifier.semantics { liveRegion = LiveRegionMode.Polite }, color = palette.dim)
    } else Answers(stranger, viewModel, onChat, onInvited)
}

@Composable
private fun Answers(stranger: Stranger, viewModel: MatchViewModel, onChat: (String) -> Unit, onInvited: () -> Unit) = Column {
    val agreeing = remember { viewModel.action() }
    val refusing = remember { viewModel.action() }
    val yes by agreeing.state.collectAsStateWithLifecycle()
    val no by refusing.state.collectAsStateWithLifecycle()
    val isBusy = yes.isBusy || no.isBusy
    val yesLabel = if (stranger.isInvitation) "接受" else "想聊聊"
    val noLabel = if (stranger.isInvitation) "婉拒" else "略過"
    val isWide = LocalIsWide.current
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
        val share = if (isWide) Modifier else Modifier.weight(1f)
        Button(
            label = yesLabel,
            onClick = {
                agreeing.run {
                    val chat = viewModel.agree(stranger)
                    if (chat != null) onChat(chat.code) else onInvited()
                }
            },
            modifier = share.semantics { contentDescription = "$yesLabel ${stranger.alias}" },
            look = Look.Ghost,
            isBusy = yes.isBusy,
            isEnabled = !isBusy,
            hasFailed = yes.notice != null,
        )
        Button(
            label = noLabel,
            onClick = { refusing.run { viewModel.refuse(stranger) } },
            modifier = share.semantics { contentDescription = "$noLabel ${stranger.alias}" },
            look = Look.Quiet,
            isBusy = no.isBusy,
            isEnabled = !isBusy,
            hasFailed = no.notice != null,
        )
    }
    ErrorText(yes.notice ?: no.notice)
}

@Composable
private fun TurningSeal(seed: String) {
    val angle = if (LocalCalm.current) null else rememberInfiniteTransition(label = "seal")
        .animateFloat(0f, 360f, infiniteRepeatable(tween(TURN_MS, easing = LinearEasing)), "seal")
    Omen(
        seed = seed,
        modifier = Modifier.size(72.dp).graphicsLayer { rotationZ = angle?.value ?: 0f },
        width = 0.8f,
        color = LocalPalette.current.accent,
    )
}

@Composable
private fun Modifier.risen(index: Int): Modifier {
    val isCalm = LocalCalm.current
    var hasRisen by rememberSaveable { mutableStateOf(isCalm) }
    val rise = remember { Animatable(if (hasRisen) 1f else 0f) }
    LaunchedEffect(Unit) {
        hasRisen = true
        rise.animateTo(1f, tween(700, index * 70, Tide))
    }
    return graphicsLayer {
        alpha = rise.value
        translationY = 18.dp.toPx() * (1 - rise.value)
    }
}
