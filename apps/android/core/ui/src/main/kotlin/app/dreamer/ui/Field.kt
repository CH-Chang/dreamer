package app.dreamer.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.KeyboardActionHandler
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.maxLengthTrim
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val fieldStyle = TextStyle(fontSize = 16.sp, lineHeight = 30.sp)

@Composable
internal fun Modifier.underlined(isActive: Boolean, isInvalid: Boolean = false): Modifier {
    val palette = LocalPalette.current
    val color by animateColorAsState(if (isInvalid) palette.warn else palette.accent, label = "stroke")
    val reach = animateFloatAsState(if (isActive || isInvalid) 1f else 0f, tween(320, easing = Tide), label = "stroke")
    var touch by remember { mutableFloatStateOf(0f) }
    return pointerInput(Unit) {
        awaitEachGesture { touch = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial).position.x }
    }.drawBehind {
        val line = 1.dp.toPx()
        drawRect(palette.edge, Offset(0f, size.height - line), Size(size.width, line))
        val from = touch.coerceIn(0f, size.width) * (1 - reach.value)
        drawRect(color, Offset(from, size.height - line * 2), Size(size.width * reach.value, line * 2))
    }
}

@Composable
fun Field(
    state: TextFieldState,
    modifier: Modifier = Modifier,
    label: String? = null,
    name: String? = label,
    placeholder: String = "",
    error: String? = null,
    max: Int? = null,
    lines: TextFieldLineLimits = TextFieldLineLimits.SingleLine,
    keyboard: KeyboardOptions = KeyboardOptions.Default,
    isEnabled: Boolean = true,
    isReadOnly: Boolean = false,
    isInvalid: Boolean = error != null,
    showsCount: Boolean = max != null,
    style: TextStyle = fieldStyle,
    source: MutableInteractionSource = remember { MutableInteractionSource() },
    onSubmit: KeyboardActionHandler? = null,
    end: @Composable () -> Unit = {},
) {
    val palette = LocalPalette.current
    val isFocused by source.collectIsFocusedAsState()
    val labelColor by animateColorAsState(
        if (isInvalid) palette.warn else if (isFocused) palette.accent else palette.dim, tween(180), label = "label",
    )
    Column(modifier.alpha(if (isEnabled) 1f else DISABLED)) {
        if (label != null) Text(label, Modifier.padding(bottom = 4.dp), Type.small, labelColor)
        Row(
            modifier = Modifier.fillMaxWidth().underlined(isFocused, isInvalid).heightIn(min = 44.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = if (lines == TextFieldLineLimits.SingleLine) Alignment.CenterVertically else Alignment.Bottom,
        ) {
            BasicTextField(
                state = state,
                modifier = Modifier.weight(1f).padding(vertical = 6.dp).semantics {
                    if (name != null) contentDescription = name
                    if (error != null) error(error)
                },
                enabled = isEnabled,
                readOnly = isReadOnly,
                inputTransformation = max?.let { InputTransformation.maxLengthTrim(it) },
                textStyle = style.copy(color = palette.fore),
                keyboardOptions = keyboard,
                onKeyboardAction = onSubmit,
                lineLimits = lines,
                interactionSource = source,
                cursorBrush = SolidColor(palette.accent),
                decorator = { field ->
                    Box {
                        if (state.text.isEmpty()) Text(placeholder, style = style, color = palette.faint)
                        field()
                    }
                },
            )
            end()
        }
        ErrorText(error)
        if (max != null && showsCount) {
            val length = state.text.length
            val color = if (length >= max) palette.warn else if (length >= max * 0.9) palette.accentBright else palette.dim
            Text("$length / $max", Modifier.fillMaxWidth().padding(top = 6.dp), Type.small, color, TextAlign.End)
        }
    }
}
