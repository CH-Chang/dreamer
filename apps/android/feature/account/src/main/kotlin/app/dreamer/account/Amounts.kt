package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.dreamer.data.Limit
import app.dreamer.data.LimitInput
import app.dreamer.data.ModelKind
import app.dreamer.data.SYSTEM_SCOPE
import app.dreamer.ui.Choice
import app.dreamer.ui.Field

private const val MAX_DIGITS = 4
private val numbers = KeyboardOptions(keyboardType = KeyboardType.Number)

internal data class Amounts(val daily: Int, val monthly: Int)

internal val kindChoices = listOf(Choice(ModelKind.Comic, "漫畫"), Choice(ModelKind.Video, "影片"))

internal val ModelKind.label get() = kindChoices.find { it.value == this }?.label ?: "文字"

private val initialAmounts = mapOf(ModelKind.Comic to Amounts(10, 60), ModelKind.Video to Amounts(5, 30))

internal fun defaultsOf(limits: List<Limit>) = initialAmounts.map { (kind, initial) ->
    val saved = limits.find { it.scope == SYSTEM_SCOPE && it.type == kind }
    LimitInput(kind, SYSTEM_SCOPE, saved?.daily ?: initial.daily, saved?.monthly ?: initial.monthly)
}

internal fun amountOf(text: CharSequence) =
    text.takeIf { it.length in 1..MAX_DIGITS && it.all { digit -> digit in '0'..'9' } }?.toString()?.toInt()

@Stable
internal class AmountState(private val former: Amounts?) {
    val daily = TextFieldState(former?.daily?.toString().orEmpty())
    val monthly = TextFieldState(former?.monthly?.toString().orEmpty())

    val amounts: Amounts?
        get() {
            return Amounts(amountOf(daily.text) ?: return null, amountOf(monthly.text) ?: return null)
        }
    val isChanged get() = amounts != former
}

@Composable
internal fun rememberAmounts(former: Amounts?) = remember(former) { AmountState(former) }

@Composable
internal fun AmountFields(state: AmountState, name: String, modifier: Modifier = Modifier) =
    Row(modifier.fillMaxWidth(), Arrangement.spacedBy(18.dp)) {
        AmountField(state.daily, "每日", name, Modifier.weight(1f))
        AmountField(state.monthly, "每月", name, Modifier.weight(1f))
    }

@Composable
private fun AmountField(state: TextFieldState, label: String, name: String, modifier: Modifier) = Field(
    state = state,
    modifier = modifier,
    label = label,
    name = "$name${label}上限",
    max = MAX_DIGITS,
    showsCount = false,
    keyboard = numbers,
    isInvalid = state.text.isNotEmpty() && amountOf(state.text) == null,
)
