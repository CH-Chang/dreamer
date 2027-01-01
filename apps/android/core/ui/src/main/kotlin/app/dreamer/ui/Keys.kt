package app.dreamer.ui

import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.isMetaPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type

val KeyEvent.isSubmit get() = key == Key.Enter && (isCtrlPressed || isMetaPressed)

fun Modifier.onKeys(work: (KeyEvent) -> Boolean) = onPreviewKeyEvent { it.type == KeyEventType.KeyDown && work(it) }
