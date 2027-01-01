package app.dreamer.dream

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Dream
import app.dreamer.data.Loaded
import app.dreamer.data.attempt
import app.dreamer.ui.Button
import app.dreamer.ui.Choice
import app.dreamer.ui.ChoiceGroup
import app.dreamer.ui.Dim
import app.dreamer.ui.DreamPulse
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.LocalUser
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val shapes = CardShape.entries.map { Choice(it, it.label, it.hint) }

@Composable
internal fun PostcardRow(dream: Dream, comic: String?) = SheetRow("把夢做成明信片", Glyph.Image) {
    val viewModel = hiltViewModel<ArtViewModel>()
    val context = LocalContext.current
    val palette = LocalPalette.current
    val owner = LocalUser.current?.name.orEmpty()
    val share = remember { viewModel.action() }
    val sharing by share.state.collectAsStateWithLifecycle()
    var shape by remember { mutableStateOf(CardShape.Postcard) }
    var round by remember { mutableIntStateOf(0) }
    var card by remember { mutableStateOf<Loaded<Bitmap>>(Loaded.Waiting) }
    val room = LocalWindowInfo.current.containerDpSize.height * 0.44f
    LaunchedEffect(shape, dream, comic, owner, palette, round) {
        card = Loaded.Waiting
        card = attempt {
            val file = comic?.takeIf { shape == CardShape.Postcard }?.let { viewModel.file(it) {} }
            paint(Card(shape, dream, file, owner), palette)
        }
    }

    ChoiceGroup("樣式", shape, shapes) { shape = it }
    Box(Modifier.fillMaxWidth().height(room), Alignment.Center) {
        when (val shown = card) {
            Loaded.Waiting -> DreamPulse("正在畫")
            is Loaded.Failed -> LoadError("畫不出這張圖，請重試", { round++ })
            is Loaded.Ready -> Image(
                bitmap = remember(shown) { shown.value.asImageBitmap() },
                contentDescription = "${shape.label}：${dream.title.ifEmpty { "無標題" }}",
                modifier = Modifier.border(1.dp, palette.line),
            )
        }
    }
    Button(
        label = "分享",
        onClick = {
            val picture = (card as? Loaded.Ready)?.value ?: return@Button
            share.run {
                val name = "夢貘-${shape.label}-${dream.date}"
                val file = File(context.cacheDir, "cards/$name.png")
                withContext(Dispatchers.IO) {
                    file.parentFile?.mkdirs()
                    file.outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
                }
                context.sharePicture(file, name)
                file.delete()
            }
        },
        glyph = Glyph.Share,
        isBusy = sharing.isBusy,
        isEnabled = card is Loaded.Ready,
        hasFailed = sharing.notice != null,
    )
    ErrorText(sharing.notice)
    Dim("圖片在你的裝置上畫好，不會上傳。")
}
