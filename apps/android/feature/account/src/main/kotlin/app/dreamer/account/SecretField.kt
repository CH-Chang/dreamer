package app.dreamer.account

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.KeyboardActionHandler
import androidx.compose.foundation.text.input.OutputTransformation
import androidx.compose.foundation.text.input.TextFieldDecorator
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.password
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Rule
import app.dreamer.ui.Text
import app.dreamer.ui.Type

private val hidden = OutputTransformation { replace(0, length, "•".repeat(length)) }

@Composable
internal fun SecretField(state: TextFieldState, label: String, isBusy: Boolean, isInvalid: Boolean, onSubmit: () -> Unit) = Stack(0.dp) {
    val palette = LocalPalette.current
    Text(label, Modifier.padding(bottom = 4.dp), Type.small, if (isInvalid) palette.warn else palette.dim)
    BasicTextField(
        state = state,
        modifier = Modifier.fillMaxWidth().semantics {
            contentDescription = label
            password()
        },
        readOnly = isBusy,
        textStyle = Type.body.copy(color = palette.fore),
        keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Password),
        onKeyboardAction = KeyboardActionHandler { onSubmit() },
        lineLimits = TextFieldLineLimits.SingleLine,
        cursorBrush = SolidColor(palette.accent),
        outputTransformation = hidden,
        decorator = TextFieldDecorator { field -> Box(Modifier.heightIn(min = 44.dp), Alignment.CenterStart) { field() } },
    )
    Rule()
}
