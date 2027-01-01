package app.dreamer.account

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.KeyboardActionHandler
import androidx.compose.foundation.text.input.TextFieldDecorator
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.dreamer.ui.Dim
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import java.text.Normalizer
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filter

internal const val CODE_LENGTH = 6
private const val NAME = "驗證器上的六位數字"

internal fun digitsOf(text: String) =
    Normalizer.normalize(text, Normalizer.Form.NFKC).filter { it in '0'..'9' }.take(CODE_LENGTH)

private val digitsOnly = InputTransformation {
    val typed = asCharSequence().toString()
    val digits = digitsOf(typed)
    if (digits != typed) replace(0, length, digits)
}

@Composable
internal fun CodeField(
    state: TextFieldState,
    isBusy: Boolean,
    isInvalid: Boolean,
    focus: FocusRequester = remember { FocusRequester() },
    onComplete: (String) -> Unit,
) = Column(Modifier.fillMaxWidth()) {
    val source = remember { MutableInteractionSource() }
    val isFocused by source.collectIsFocusedAsState()
    val complete by rememberUpdatedState(onComplete)
    LaunchedEffect(state) {
        snapshotFlow { state.text.toString() }.drop(1).filter { it.length == CODE_LENGTH }.collect { complete(it) }
    }
    LaunchedEffect(focus) { focus.requestFocus() }
    Dim(NAME)
    BasicTextField(
        state = state,
        modifier = Modifier.align(Alignment.CenterHorizontally).focusRequester(focus).semantics {
            contentDescription = NAME
            contentType = ContentType.SmsOtpCode
        },
        readOnly = isBusy,
        inputTransformation = digitsOnly,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done),
        onKeyboardAction = KeyboardActionHandler { if (state.text.length == CODE_LENGTH) complete(state.text.toString()) },
        lineLimits = TextFieldLineLimits.SingleLine,
        interactionSource = source,
        decorator = TextFieldDecorator { Digits(state.text, isFocused, isInvalid) },
    )
}

@Composable
private fun Digits(text: CharSequence, isFocused: Boolean, isInvalid: Boolean) = Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
    val palette = LocalPalette.current
    val color = if (isInvalid) palette.warn else if (isFocused) palette.accent else palette.edge
    repeat(CODE_LENGTH) { place ->
        val isNext = isFocused && place == text.length.coerceAtMost(CODE_LENGTH - 1)
        val stroke = if (isNext) 3.dp else if (isFocused) 2.dp else 1.dp
        Box(
            Modifier.width(36.dp).height(56.dp).drawBehind {
                drawRect(color, Offset(0f, size.height - stroke.toPx()), Size(size.width, stroke.toPx()))
            },
            Alignment.Center,
        ) { Text(text.getOrNull(place)?.toString().orEmpty(), style = Type.title.copy(fontSize = 24.sp)) }
    }
}
