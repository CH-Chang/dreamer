package app.dreamer.messages

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.dreamer.data.MatchChat
import app.dreamer.engraving.LocalScene
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Rule
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.ink

@Composable
internal fun StarStrip(chat: MatchChat, onOpen: () -> Unit) {
    val palette = LocalPalette.current
    val scene = LocalScene.current
    val stage = chat.stage
    var seen by rememberSaveable { mutableIntStateOf(stage) }
    var lit by remember { mutableIntStateOf(stage) }
    var center by remember { mutableStateOf(Offset.Zero) }
    val isNew = stage > seen
    val ground = animateColorAsState(if (isNew) palette.glow else palette.glow.copy(alpha = 0f), tween(600), label = "strip")
    val color by animateColorAsState(if (isNew) palette.accentBright else palette.dim, tween(300), label = "strip")
    LaunchedEffect(stage) {
        if (stage > lit) scene.pulse(center, 1.4)
        lit = stage
    }
    val line = when {
        isNew -> "新的星亮了，看看打開了什麼"
        chat.isOpen -> chat.progress
        else -> "你們的星圖"
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .onGloballyPositioned { center = it.boundsInWindow().center }
            .ink(RectangleShape, label = "星圖") {
                seen = stage
                onOpen()
            }
            .drawBehind { drawRect(ground.value) }
            .heightIn(min = 44.dp)
            .padding(horizontal = 16.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Constellation(chat.code, stage, Modifier.width(160.dp))
        val spoken = Modifier.weight(1f).semantics {
            contentDescription = "星圖，$line"
            if (isNew) liveRegion = LiveRegionMode.Polite
        }
        Text(line, spoken, Type.small, color)
    }
    Rule()
}
