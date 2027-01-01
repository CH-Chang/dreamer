package app.dreamer.messages

import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

private const val NEAR_TOP = 8

@Stable
internal class ThreadScroll(val state: LazyListState, private val reach: Int) {
    var hasNews by mutableStateOf(false)
    private var newest: String? = null

    val isAtBottom get() = state.firstVisibleItemIndex == 0 && state.firstVisibleItemScrollOffset < reach
    val isNearTop
        get() = state.layoutInfo.run { (visibleItemsInfo.lastOrNull()?.index ?: 0) >= totalItemsCount - NEAR_TOP }

    fun follow(next: String?, isMine: Boolean) {
        val former = newest
        newest = next
        if (former == null || next == null || next == former) return
        if (isMine || isAtBottom) state.requestScrollToItem(0) else hasNews = true
    }
}
