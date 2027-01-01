package app.dreamer.messages

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import app.dreamer.data.MatchProfile

@Stable
internal class MatchDesk {
    var isChanging by mutableStateOf(false)
        private set
    private var draft: MatchDraft? = null

    fun draftOf(former: MatchProfile?) = draft ?: MatchDraft(former).also { draft = it }

    fun open() {
        draft = null
        isChanging = true
    }

    fun close() {
        draft = null
        isChanging = false
    }

    companion object {
        val Saver = listSaver<MatchDesk, Any?>(
            save = { listOf(it.isChanging, it.draft?.saved()) },
            restore = { (isChanging, saved) ->
                MatchDesk().apply {
                    this.isChanging = isChanging as Boolean
                    draft = (saved as List<*>?)?.let { MatchDraft().apply { restore(it) } }
                }
            },
        )
    }
}

@Composable
internal fun rememberMatchDesk() = rememberSaveable(saver = MatchDesk.Saver) { MatchDesk() }
