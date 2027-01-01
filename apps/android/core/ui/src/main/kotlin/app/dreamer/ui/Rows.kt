package app.dreamer.ui

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.background
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.Row as Line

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
    val isPressed by source.collectIsPressedAsState()
    val shift by animateDpAsState(if (isPressed) 8.dp else 0.dp, tween(400, easing = Tide), label = "row")
    Line(
        modifier = modifier
            .fillMaxWidth()
            .ruled(LocalPalette.current.line)
            .then(if (onClick != null) Modifier.clickable(source, null, isEnabled, role = Role.Button, onClick = onClick) else Modifier)
            .alpha(if (isEnabled) 1f else DISABLED)
            .heightIn(min = 56.dp)
            .padding(start = shift, top = 8.dp, bottom = 8.dp),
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
            onClick != null -> Icon(if (isExpanded == true) Glyph.Down else Glyph.Next, size = 16.dp, color = palette.dim)
        }
    }
}

@Composable
fun SwitchRow(label: String, isOn: Boolean, glyph: Glyph? = null, hint: String? = null, isEnabled: Boolean = true, onChange: (Boolean) -> Unit) =
    Row(label, glyph = glyph, hint = hint, isEnabled = isEnabled, end = { Switch(isOn) }, onClick = { onChange(!isOn) })
