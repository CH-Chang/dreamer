package app.dreamer.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf

@Stable
class Guard {
    var asked by mutableStateOf<(() -> Unit)?>(null)
        private set
    private var isDirty = false

    fun leave(go: () -> Unit) {
        if (isDirty) asked = go else go()
    }

    fun stay() {
        asked = null
    }

    fun discard() {
        val go = asked
        release()
        go?.invoke()
    }

    fun release() = watch(false)

    fun watch(isDirty: Boolean) {
        this.isDirty = isDirty
        if (!isDirty) asked = null
    }
}

val LocalGuard = staticCompositionLocalOf { Guard() }

@Composable
fun UnsavedGuard(isDirty: Boolean) {
    val guard = LocalGuard.current
    DisposableEffect(guard, isDirty) {
        guard.watch(isDirty)
        onDispose(guard::release)
    }
    MessageBox(
        isOpen = guard.asked != null,
        title = "還沒儲存",
        message = "離開會失去剛才的修改。",
        confirm = "放棄修改",
        cancel = "繼續編輯",
        onConfirm = guard::discard,
        onCancel = guard::stay,
    )
}

class GuardedNavigator(private val navigator: Navigator, private val guard: Guard) : Navigator {
    override fun go(place: Place) = guard.leave { navigator.go(place) }
    override fun back() = guard.leave(navigator::back)
    override fun signIn() = guard.leave(navigator::signIn)
}
