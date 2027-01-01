package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.LocalDock
import app.dreamer.ui.Rule
import app.dreamer.ui.Skeleton
import app.dreamer.ui.topInset

@Composable
internal fun WhileStarted(key: Any?, work: suspend () -> Unit) {
    val lifecycle = LocalLifecycleOwner.current
    LaunchedEffect(key, lifecycle) { lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { work() } }
}

@Composable
internal fun TalkFrame(
    back: String,
    onBack: (() -> Unit)?,
    modifier: Modifier = Modifier,
    head: @Composable RowScope.() -> Unit = {},
    content: @Composable ColumnScope.() -> Unit,
) {
    val dock = WindowInsets(bottom = LocalDock.current)
    Column(
        modifier
            .fillMaxSize()
            .padding(top = topInset())
            .windowInsetsPadding(WindowInsets.ime.union(WindowInsets.navigationBars).union(dock)),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = 16.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (onBack != null) IconButton(Glyph.Back, back, onBack)
            head()
        }
        Rule()
        content()
    }
}

@Composable
internal fun TalkFoot(notice: String?, content: @Composable ColumnScope.() -> Unit) = Column(
    modifier = Modifier
        .fillMaxWidth()
        .heightIn(max = LocalWindowInfo.current.containerDpSize.height * 0.6f)
        .verticalScroll(rememberScrollState())
        .padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 10.dp),
    verticalArrangement = Arrangement.spacedBy(8.dp),
) {
    if (notice != null) Dim(notice, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
    content()
}

@Composable
internal fun TalkSkeleton() = Column(Modifier.fillMaxWidth().padding(20.dp), Arrangement.spacedBy(16.dp)) {
    Skeleton(Modifier.fillMaxWidth(0.66f).height(48.dp))
    Skeleton(Modifier.fillMaxWidth(0.5f).height(48.dp).align(Alignment.End))
    Skeleton(Modifier.fillMaxWidth(0.6f).height(48.dp))
}
