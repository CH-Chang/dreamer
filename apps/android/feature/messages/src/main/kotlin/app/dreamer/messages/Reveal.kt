package app.dreamer.messages

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseIn
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.center
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toOffset
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.LAST_STAGE
import app.dreamer.data.MatchChat
import app.dreamer.engraving.LocalCalm
import app.dreamer.engraving.LocalScene
import app.dreamer.ui.Avatar
import app.dreamer.ui.Button
import app.dreamer.ui.Heading
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Look
import app.dreamer.ui.Omen
import app.dreamer.ui.Place
import app.dreamer.ui.Text
import app.dreamer.ui.Tide
import kotlinx.coroutines.delay

private const val MEETING_MS = 1600L
private const val WHOLE_MS = 4100

@Stable
private class Encounter(isCalm: Boolean) {
    private val clock = Animatable(if (isCalm) 1f else 0f)

    suspend fun play() {
        clock.animateTo(1f, tween(WHOLE_MS, easing = LinearEasing))
    }

    fun at(delay: Int, length: Int, easing: Easing = Tide) =
        easing.transform(((clock.value * WHOLE_MS - delay) / length).coerceIn(0f, 1f))
}

@Composable
internal fun ColumnScope.Reveal(chat: MatchChat, handle: String, viewModel: MatchChatViewModel) {
    val me = LocalUser.current
    val navigator = LocalNavigator.current
    val scene = LocalScene.current
    val window = LocalWindowInfo.current
    val isCalm = LocalCalm.current
    val meeting = remember { Encounter(isCalm) }
    val person by remember(handle) { viewModel.person(handle) }.collectAsStateWithLifecycle(null)
    val hasFailed by viewModel.hasFailed.collectAsStateWithLifecycle(false)
    val name = person?.name ?: "@$handle"

    LaunchedEffect(hasFailed, handle) { if (hasFailed) viewModel.moveFailed(handle) }
    LaunchedEffect(Unit) { viewModel.refresh() }
    LaunchedEffect(meeting) { meeting.play() }
    LaunchedEffect(scene) {
        delay(MEETING_MS)
        scene.pulse(window.containerSize.center.toOffset(), 1.8)
    }

    Column(
        modifier = Modifier
            .weight(1f)
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 24.dp),
        verticalArrangement = Arrangement.spacedBy(28.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Constellation(chat.code, LAST_STAGE, Modifier.widthIn(max = 480.dp), isJoined = true)
        Box(Modifier.fillMaxWidth(), Alignment.TopCenter) {
            Ring(meeting)
            Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                val half = Modifier.weight(1f, fill = false)
                val seed = chat.stranger.seed
                if (me != null) Figure("${chat.code}/$seed", me.handle, me.name, me.avatarUrl, -0.45f, meeting, half)
                Figure(seed, handle, name, person?.avatarUrl.orEmpty(), 0.45f, meeting, half)
            }
        }
        Column(
            modifier = Modifier.words(meeting, 2700),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Heading("你們認出彼此了")
            Text("${chat.stranger.alias}是 $name", align = TextAlign.Center)
            FlowRow(Modifier.padding(top = 12.dp), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
                Button("繼續聊天", { navigator.go(Place.Conversation(handle)) })
                Button("看個人頁", { navigator.go(Place.Person(handle)) }, look = Look.Ghost)
            }
        }
    }
}

private fun mix(from: Float, to: Float, share: Float) = from + (to - from) * share

private fun Modifier.words(meeting: Encounter, delay: Int) = graphicsLayer {
    val share = meeting.at(delay, 1000)
    alpha = share
    translationY = 14.dp.toPx() * (1 - share)
}

@Composable
private fun Ring(meeting: Encounter) {
    val color = LocalPalette.current.accent.copy(alpha = 0.7f)
    Box(
        Modifier.size(112.dp).drawBehind {
            val share = meeting.at(1500, 2400, EaseOut)
            if (share <= 0f || share >= 1f) return@drawBehind
            val radius = size.minDimension / 2 * mix(0.4f, 4.5f, share)
            drawCircle(color, radius, alpha = 0.9f * (1 - share), style = Stroke(1.dp.toPx()))
        },
    )
}

@Composable
private fun Figure(
    seed: String,
    handle: String,
    name: String,
    source: String,
    from: Float,
    meeting: Encounter,
    modifier: Modifier,
) = Column(
    modifier = modifier.widthIn(max = 144.dp).graphicsLayer {
        val share = meeting.at(0, 1700)
        alpha = share
        translationX = size.width * from * (1 - share)
    },
    verticalArrangement = Arrangement.spacedBy(12.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    Box(Modifier.size(112.dp)) {
        Omen(
            seed = seed,
            modifier = Modifier.fillMaxSize().graphicsLayer {
                val share = meeting.at(0, 2400, LinearEasing)
                val turn = EaseIn.transform(share)
                alpha = minOf(share / 0.3f, (1 - share) / 0.35f).coerceIn(0f, 1f)
                rotationZ = mix(-40f, 180f, turn)
                scaleX = mix(1f, 1.35f, turn)
                scaleY = scaleX
            },
            width = 0.8f,
            color = LocalPalette.current.accent,
        )
        val face = Modifier.graphicsLayer {
            val share = meeting.at(1700, 1600)
            val blur = 10.dp.toPx() * (1 - share)
            alpha = share
            scaleX = mix(0.6f, 1f, share)
            scaleY = scaleX
            renderEffect = if (blur > 0.5f) BlurEffect(blur, blur) else null
        }
        Avatar(source, handle, 112.dp, face)
    }
    Heading(name, Modifier.words(meeting, 2300))
}
