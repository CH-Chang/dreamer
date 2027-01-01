package app.dreamer.dream

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Dream
import app.dreamer.data.omenNames
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Row
import app.dreamer.ui.Sheet
import app.dreamer.ui.Text
import app.dreamer.ui.Type

@Composable
internal fun SheetRow(label: String, glyph: Glyph, content: @Composable ColumnScope.() -> Unit) {
    var isOpen by remember { mutableStateOf(false) }
    Row(label, glyph = glyph) { isOpen = true }
    Sheet(isOpen, { isOpen = false }, label) {
        Column(Modifier.padding(bottom = 24.dp), Arrangement.spacedBy(24.dp), content = content)
    }
}

@Composable
internal fun KeepsakeRow(dream: Dream, viewModel: DreamViewModel) {
    val isOn by viewModel.showsKeepsakes.collectAsStateWithLifecycle()
    val thing = remember(isOn, dream.id, dream.title, dream.description) { if (isOn) keepsakeFor(dream) else null } ?: return
    SheetRow("這個夢留下了一件東西", Glyph.Spark) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Dim("因為夢見了${omenNames[thing.omen]}，留下${thing.kind.label}")
            Heading(thing.name, style = Type.title)
            if (thing.by != null) Text(thing.by, color = LocalPalette.current.dim)
            Text(thing.note, Modifier.padding(top = 8.dp))
        }
        Dim("這是在你的裝置上挑的，夢的內容沒有為此送出。可以在設定關掉。")
    }
}
