package app.dreamer.messages

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseIn
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleStartEffect
import app.dreamer.data.Message
import app.dreamer.data.OnceState
import app.dreamer.data.Talk
import app.dreamer.engraving.LocalCalm
import app.dreamer.ui.Button
import app.dreamer.ui.DreamPulse
import app.dreamer.ui.Look
import app.dreamer.ui.Moon
import app.dreamer.ui.Text
import app.dreamer.ui.Tide
import app.dreamer.ui.ink
import kotlin.math.hypot

private const val UNVEIL_MS = 700
private const val DISSOLVE_MS = 420
private const val FADE_MS = 180
private const val SOLID = 0.55f

private fun lineFor(state: OnceState, isMine: Boolean) = when (state) {
    OnceState.Waiting -> if (isMine) "對方還沒打開" else "點一下打開"
    OnceState.Opened -> if (isMine) "對方看過了" else "你看過了"
    OnceState.Expired -> if (isMine) "過期了，對方沒有打開" else "已經過期"
}

@Composable
internal fun OncePhoto(message: Message, state: OnceState, talk: Talk<*>) {
    val isSealed = state == OnceState.Waiting
    val model = hiltViewModel<OnceViewModel>()
    if (message.isMine) {
        LaunchedEffect(state) { if (state == OnceState.Opened) model.cleanLater() }
        return OnceCover(isSealed, lineFor(state, true))
    }
    val scope = rememberCoroutineScope()
    val viewing = remember(message.id) { OnceViewing(scope) { model.open(message.id, talk) } }
    OnceCover(isSealed, lineFor(state, false), Modifier.ink(isEnabled = isSealed, onClick = viewing::ask))
    Stage(viewing.isShown, ONCE_NAME, viewing::close, isSecure = true) {
        ScreenCover()
        LifecycleStartEffect(viewing) { onStopOrDispose { viewing.shut() } }
        when (val view = viewing.view) {
            OnceView.Closed -> Unit
            OnceView.Sealed -> Note("打開後只能看這一次。關掉或離開這個畫面，照片就會消失。", hasMoon = true) {
                Button("打開照片", viewing::open)
            }
            OnceView.Loading -> DreamPulse("正在打開照片")
            is OnceView.Open -> Photo(view, viewing::shut)
            is OnceView.Failed -> Note(view.notice) {
                if (view.canRetry) Button("重試", viewing::open, look = Look.Ghost)
            }
        }
    }
}

@Composable
private fun Note(text: String, hasMoon: Boolean = false, action: @Composable () -> Unit) = Column(
    modifier = Modifier.padding(24.dp).widthIn(max = 352.dp),
    verticalArrangement = Arrangement.spacedBy(24.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    if (hasMoon) Moon(1f, Modifier.size(96.dp))
    Text(text, align = TextAlign.Center)
    action()
}

@Composable
private fun Photo(view: OnceView.Open, onGone: () -> Unit) {
    val isCalm = LocalCalm.current
    val veil = remember(view.picture) { Animatable(0f) }
    LaunchedEffect(view.isLeaving) {
        if (!view.isLeaving) veil.animateTo(1f, tween(if (isCalm) FADE_MS else UNVEIL_MS, easing = Tide)) else {
            veil.animateTo(0f, tween(if (isCalm) FADE_MS else DISSOLVE_MS, easing = EaseIn))
            onGone()
        }
    }
    Image(
        bitmap = view.picture,
        contentDescription = ONCE_NAME,
        modifier = Modifier
            .fillMaxSize()
            .graphicsLayer {
                alpha = veil.value.coerceIn(0f, 1f)
                compositingStrategy = CompositingStrategy.Offscreen
                val blur = if (view.isLeaving && !isCalm) 14.dp.toPx() * (1 - veil.value) else 0f
                renderEffect = if (blur > 0.5f) BlurEffect(blur, blur) else null
            }
            .drawWithCache {
                val reach = hypot(size.width, size.height) / 2 / SOLID
                onDrawWithContent {
                    drawContent()
                    val radius = reach * veil.value
                    if (isCalm || radius >= reach) return@onDrawWithContent
                    val mask = Brush.radialGradient(SOLID to Color.Black, 1f to Color.Transparent, center = center, radius = radius.coerceAtLeast(1f))
                    drawRect(mask, Offset.Zero, size, blendMode = BlendMode.DstIn)
                }
            },
        contentScale = ContentScale.Fit,
    )
}
