package app.dreamer.messages

import android.net.Uri
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.content.ReceiveContentListener
import androidx.compose.foundation.content.TransferableContent
import androidx.compose.foundation.content.consume
import androidx.compose.foundation.content.contentReceiver
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Text
import app.dreamer.ui.Type

@Stable
@OptIn(ExperimentalFoundationApi::class)
internal class FileDrop(private val composer: Composer) {
    var isOver by mutableStateOf(false)
        private set

    private val listener = object : ReceiveContentListener {
        override fun onDragEnter() {
            isOver = true
        }

        override fun onDragExit() {
            isOver = false
        }

        override fun onDragEnd() {
            isOver = false
        }

        override fun onReceive(transferableContent: TransferableContent): TransferableContent? {
            val files = mutableListOf<Uri>()
            val rest = transferableContent.consume { item -> item.uri?.let(files::add) == true }
            isOver = false
            if (files.isNotEmpty()) composer.add(files)
            return rest
        }
    }

    val area = Modifier.contentReceiver(listener)
}

@Composable
internal fun rememberFileDrop(composer: Composer) = remember(composer) { FileDrop(composer) }

@Composable
internal fun BoxScope.DropHint(drop: FileDrop) {
    if (!drop.isOver) return
    Box(Modifier.matchParentSize().background(LocalPalette.current.ground.copy(alpha = 0.85f)), Alignment.Center) {
        Text("放開就能加入", style = Type.head)
    }
}
