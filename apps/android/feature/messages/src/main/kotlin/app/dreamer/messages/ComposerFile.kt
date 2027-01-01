package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.dreamer.data.AttachmentKind
import app.dreamer.ui.Corner
import app.dreamer.ui.Dim
import app.dreamer.ui.Feel
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.Switch
import app.dreamer.ui.Text
import app.dreamer.ui.rememberFeel
import coil3.compose.AsyncImage

private fun PreparedFile.ratio() =
    if (width != null && height != null) (width.toFloat() / height).coerceIn(0.5f, 3f) else 4f / 3

@Composable
internal fun FilePreview(file: PreparedFile, modifier: Modifier = Modifier, height: Dp = 224.dp) = when (file.kind) {
    AttachmentKind.Audio -> AudioPlayer(file.source, file.name, file.seconds ?: 0, modifier)
    AttachmentKind.Video -> VideoPlayer(
        file.source, file.name, modifier.clip(Corner).width(height * file.ratio()).aspectRatio(file.ratio()), startsAtOnce = false,
    )
    AttachmentKind.Image -> AsyncImage(
        file.file, file.name, modifier.clip(Corner).heightIn(max = height).aspectRatio(file.ratio()), contentScale = ContentScale.Fit,
    )
}

@Composable
internal fun ComposerFile(file: PreparedFile, composer: Composer, isSending: Boolean) = Column(
    Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp),
) {
    val feel = rememberFeel()
    val isAudio = file.kind == AttachmentKind.Audio
    val about = "${file.name} · ${megabytes(file.size)}"
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        if (isAudio) FilePreview(file, Modifier.weight(1f)) else {
            FilePreview(file, Modifier.sizeIn(maxWidth = 144.dp, maxHeight = 112.dp), height = 112.dp)
            Dim(about, Modifier.weight(1f))
        }
        IconButton(Glyph.Close, "移除檔案", { composer.attach(null) }, isEnabled = !isSending)
    }
    if (isAudio) Dim(about)
    if (composer.offersOnce) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(Corner)
                .toggleable(file.isOnce, enabled = !isSending, role = Role.Switch) {
                    feel(if (it) Feel.On else Feel.Off)
                    composer.setOnce(it)
                }
                .heightIn(min = 44.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Switch(file.isOnce)
            Text("只能看一次")
        }
        Dim("對方看過後就不能再看，但仍可能用其他方式留下照片。", Modifier.widthIn(max = 480.dp))
    }
}
