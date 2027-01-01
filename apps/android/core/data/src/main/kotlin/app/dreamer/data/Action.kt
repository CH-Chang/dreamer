package app.dreamer.data

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class Progress(val isBusy: Boolean = false, val isDone: Boolean = false, val notice: String? = null)

class Action(private val scope: CoroutineScope) {
    private val progress = MutableStateFlow(Progress())

    val state = progress.asStateFlow()

    fun forget() = progress.update { if (it.isBusy) it else Progress() }

    fun run(work: suspend () -> Unit) {
        if (progress.value.isBusy) return
        progress.value = Progress(isBusy = true)
        scope.launch {
            progress.value = when (val result = attempt(work)) {
                is Loaded.Failed -> Progress(notice = result.notice)
                else -> Progress(isDone = true)
            }
        }
    }
}
