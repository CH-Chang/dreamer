package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyItemScope
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import app.dreamer.data.Dated
import app.dreamer.data.Listed
import app.dreamer.data.LiveList
import app.dreamer.ui.Button
import app.dreamer.ui.LoadError
import app.dreamer.ui.Look
import app.dreamer.ui.Skeleton
import kotlinx.coroutines.launch

internal fun <T : Dated> LazyListScope.listedItems(
    listed: Listed<T>,
    list: LiveList<T>,
    more: String,
    empty: @Composable () -> Unit,
    row: @Composable LazyItemScope.(T) -> Unit,
) {
    val notice = listed.notice
    if (listed.items.isEmpty()) item("#state") {
        when {
            notice != null -> {
                val scope = rememberCoroutineScope()
                LoadError(notice, { scope.launch { list.refresh() } }, acrossPage)
            }
            listed.isLoaded -> empty()
            else -> ListSkeleton()
        }
    }
    items(listed.items, Dated::key) { row(it) }
    if (listed.cursor != null) item("#more") {
        val scope = rememberCoroutineScope()
        LaunchedEffect(listed.cursor) { if (notice == null) list.extend() }
        Box(Modifier.fillMaxWidth().padding(16.dp), Alignment.Center) {
            Button(
                label = more,
                onClick = { scope.launch { list.extend() } },
                look = Look.Quiet,
                isBusy = listed.isExtending,
                hasFailed = true,
                isSmall = true,
            )
        }
    }
}

@Composable
private fun ListSkeleton() = Column(acrossPage, Arrangement.spacedBy(16.dp)) {
    repeat(3) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Skeleton(Modifier.size(44.dp).clip(CircleShape))
            Skeleton(Modifier.weight(1f).height(40.dp))
        }
    }
}
