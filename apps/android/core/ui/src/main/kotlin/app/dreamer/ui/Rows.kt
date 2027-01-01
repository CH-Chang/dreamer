package app.dreamer.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row as Line
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

internal val rowTouch = InkTouch(bleed = 12.dp)

@Composable
fun Rows(modifier: Modifier = Modifier, content: @Composable () -> Unit) = Column(modifier.fillMaxWidth()) {
    Rule()
    content()
}

@Composable
fun Rule(modifier: Modifier = Modifier) = Box(modifier.fillMaxWidth().height(1.dp).background(LocalPalette.current.line))

internal fun Modifier.ruled(color: Color) = drawBehind {
    val line = 1.dp.toPx()
    drawRect(color, Offset(0f, size.height - line), Size(size.width, line))
}

@Composable
fun RowFrame(onClick: (() -> Unit)?, modifier: Modifier = Modifier, isEnabled: Boolean = true, content: @Composable () -> Unit) {
    val source = remember { MutableInteractionSource() }
    val press = rememberPress(source)
    Line(
        modifier = modifier
            .fillMaxWidth()
            .ruled(LocalPalette.current.line)
            .then(if (onClick != null) Modifier.clickable(source, rowTouch, isEnabled, role = Role.Button, onClick = onClick) else Modifier)
            .alpha(if (isEnabled) 1f else DISABLED)
            .heightIn(min = 56.dp)
            .padding(vertical = 8.dp)
            .graphicsLayer { translationX = 6.dp.toPx() * press.value },
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) { content() }
}

@Composable
fun Row(
    label: String,
    modifier: Modifier = Modifier,
    glyph: Glyph? = null,
    hint: String? = null,
    value: String? = null,
    isWarning: Boolean = false,
    isBusy: Boolean = false,
    isEnabled: Boolean = true,
    isExpanded: Boolean? = null,
    end: (@Composable () -> Unit)? = null,
    onClick: (() -> Unit)? = null,
) = RowFrame(onClick.takeUnless { isBusy }, modifier, isEnabled) {
    val palette = LocalPalette.current
    if (glyph != null) Icon(glyph, color = if (isWarning) palette.warn else palette.accent)
    Line(Modifier.fillMaxWidth(), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(label, color = if (isWarning) palette.warn else palette.fore)
            if (hint != null) Dim(hint)
        }
        if (value != null) Dim(value, Modifier.widthIn(max = 200.dp), TextAlign.End)
        when {
            end != null -> end()
            isBusy -> Spinner()
            onClick != null -> Icon(Glyph.Next, if (isExpanded == null) Modifier else Modifier.turning(isExpanded), 16.dp, palette.dim)
        }
    }
}

@Composable
private fun Modifier.turning(isDown: Boolean): Modifier {
    val turn = animateFloatAsState(if (isDown) 90f else 0f, landing(), label = "chevron")
    return graphicsLayer { rotationZ = turn.value }
}

@Composable
fun SwitchRow(label: String, isOn: Boolean, glyph: Glyph? = null, hint: String? = null, isEnabled: Boolean = true, onChange: (Boolean) -> Unit) {
    val feel = rememberFeel()
    Row(label, glyph = glyph, hint = hint, isEnabled = isEnabled, end = { Switch(isOn) }, onClick = {
        feel(if (isOn) Feel.Off else Feel.On)
        onChange(!isOn)
    })
}
