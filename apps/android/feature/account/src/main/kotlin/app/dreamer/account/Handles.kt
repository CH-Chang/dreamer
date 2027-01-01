package app.dreamer.account

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.dreamer.data.Loaded
import app.dreamer.data.attempt
import app.dreamer.ui.Field
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import kotlin.random.Random
import kotlinx.coroutines.delay

internal const val HANDLE_CHANGE_DAYS = 30
private const val TYPING_PAUSE_MS = 300L
private val handleShape = Regex("[a-z][a-z0-9_]{2,19}")
private val reserved =
    "admin administrator anonymous api dreamer everyone help me moderator null official root staff support system undefined"
        .split(' ').toSet()

internal val plainKeyboard = KeyboardOptions(
    capitalization = KeyboardCapitalization.None,
    autoCorrectEnabled = false,
    keyboardType = KeyboardType.Ascii,
)

internal fun normalizeHandle(value: String) = value.trim().removePrefix("@").lowercase()

internal fun isHandle(value: String) = handleShape.matches(value) && value !in reserved

internal fun suggestHandle() = "dream_" + List(8) { Random.nextInt(36).toString(36) }.joinToString("")

internal enum class Availability(val message: String) {
    Current("這是你現在的 ID"),
    Checking("正在確認是否可用"),
    Free("這個 ID 可以使用"),
    Taken("這個 ID 已有人使用"),
    Invalid("3 到 20 個字，只能用小寫英文、數字和底線，並以英文開頭"),
}

private data class Answer(val handle: String, val isFree: Boolean, val error: String?)

@Stable
internal class HandleState(val text: TextFieldState, private val owned: String?) {
    private var answer by mutableStateOf<Answer?>(null)

    val handle get() = normalizeHandle(text.text.toString())
    private val current get() = answer?.takeIf { it.handle == handle }
    val error get() = current?.error
    val availability
        get() = when {
            !isHandle(handle) -> Availability.Invalid
            handle == owned -> Availability.Current
            else -> current?.let { if (it.isFree) Availability.Free else Availability.Taken } ?: Availability.Checking
        }

    suspend fun check(handle: String, isFree: suspend (String) -> Boolean) {
        if (!isHandle(handle) || handle == owned || current != null) return
        delay(TYPING_PAUSE_MS)
        answer = when (val result = attempt { isFree(handle) }) {
            is Loaded.Ready -> Answer(handle, result.value, null)
            is Loaded.Failed -> Answer(handle, false, result.notice)
            Loaded.Waiting -> null
        }
    }
}

@Composable
internal fun rememberHandle(initial: String, owned: String? = null, isFree: suspend (String) -> Boolean): HandleState {
    val text = rememberTextFieldState(initial)
    val state = remember(text, owned) { HandleState(text, owned) }
    val handle = state.handle
    LaunchedEffect(state, handle) { state.check(handle, isFree) }
    return state
}

@Composable
internal fun HandleField(state: HandleState) = Column {
    val palette = LocalPalette.current
    val availability = state.availability
    val isRefused = availability == Availability.Taken || availability == Availability.Invalid
    Field(state.text, label = "公開 ID", keyboard = plainKeyboard, isInvalid = isRefused)
    Text(
        state.error ?: availability.message,
        Modifier.padding(top = 4.dp).semantics { liveRegion = LiveRegionMode.Polite },
        Type.small,
        if (isRefused) palette.warn else palette.dim,
    )
}
