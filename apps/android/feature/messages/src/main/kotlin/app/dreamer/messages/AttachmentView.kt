package app.dreamer.messages

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.CreateDocument
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Attachment
import app.dreamer.data.AttachmentKind
import app.dreamer.data.Picture
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.DreamPulse
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.Icon
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Skeleton
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.ink
import coil3.compose.AsyncImage
import coil3.compose.AsyncImagePainter.State
import coil3.network.HttpException

private val State.isMissing get() = ((this as? State.Error)?.result?.throwable as? HttpException)?.response?.code == 404

@Composable
internal fun AttachmentView(attachment: Attachment, files: AttachmentViewModel) =
    if (attachment.kind == AttachmentKind.Audio) AudioAttachment(attachment, files) else PictureAttachment(attachment, files)

@Composable
private fun Lost() = Text("檔案已遺失", color = LocalPalette.current.dim)

@Composable
private fun isLost(attachment: Attachment, files: AttachmentViewModel, hasFailed: Boolean): Boolean {
    var isLost by remember(attachment.url) { mutableStateOf(false) }
    LaunchedEffect(attachment.url, hasFailed) { if (hasFailed && !isLost) isLost = files.isGone(attachment) }
    return isLost
}

@Composable
private fun PictureAttachment(attachment: Attachment, files: AttachmentViewModel) {
    val palette = LocalPalette.current
    val isVideo = attachment.kind == AttachmentKind.Video
    val width = attachment.width
    val height = attachment.height
    val ratio = if (width != null && height != null && height > 0) (width.toFloat() / height).coerceIn(0.5f, 3f) else 4f / 3
    val window = LocalWindowInfo.current.containerDpSize
    var state by remember(attachment.url) { mutableStateOf<State>(State.Empty) }
    var attempt by remember { mutableIntStateOf(0) }
    var isOpen by remember { mutableStateOf(false) }
    var hasFailed by remember { mutableStateOf(false) }
    if (isLost(attachment, files, hasFailed || state.isMissing)) return Lost()
    Box(
        modifier = Modifier
            .width(min(288.dp, window.height * 0.5f * ratio).coerceAtLeast(128.dp))
            .aspectRatio(ratio)
            .ink {
                if (state is State.Error) attempt++
                isOpen = true
            }
            .background(palette.raised)
            .semantics { contentDescription = (if (isVideo) "播放影片 " else "放大圖片 ") + attachment.name },
        contentAlignment = Alignment.Center,
    ) {
        if (state is State.Error) Icon(if (isVideo) Glyph.Video else Glyph.Image, size = 32.dp, color = palette.dim)
        else if (state !is State.Success) Skeleton(Modifier.fillMaxSize())
        key(attempt) {
            AsyncImage(
                model = files.local(attachment)?.takeUnless { isVideo } ?: Picture(attachment.url, isThumbnail = true),
                contentDescription = null,
                modifier = Modifier.fillMaxSize(),
                onState = { state = it },
                contentScale = ContentScale.Crop,
            )
        }
        if (isVideo) Row(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .padding(6.dp)
                .background(palette.ground.copy(alpha = 0.8f), RoundedCornerShape(5.dp))
                .padding(horizontal = 8.dp, vertical = 2.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Glyph.Play, size = 16.dp)
            attachment.seconds?.let { Text(clockLength(it), style = Type.small) }
        }
    }
    Stage(isOpen, attachment.kind.label, { isOpen = false }, foot = { Download(attachment, files, Modifier.fillMaxWidth()) }) {
        val report = { failed: Boolean -> hasFailed = failed }
        if (isVideo) OpenVideo(attachment, hasFailed, report) else OpenPicture(attachment, files, report)
    }
}

@Composable
private fun OpenPicture(attachment: Attachment, files: AttachmentViewModel, onFailed: (Boolean) -> Unit) {
    var state by remember { mutableStateOf<State>(State.Empty) }
    var attempt by remember { mutableIntStateOf(0) }
    key(attempt) {
        AsyncImage(
            model = files.local(attachment) ?: Picture(attachment.url),
            contentDescription = attachment.name,
            modifier = Modifier.fillMaxSize(),
            onState = {
                state = it
                onFailed(it.isMissing)
            },
            contentScale = ContentScale.Fit,
        )
    }
    when {
        state is State.Error -> LoadError("無法顯示這個檔案，請重試", { attempt++ })
        state !is State.Success -> DreamPulse("載入中")
    }
}

@Composable
private fun OpenVideo(attachment: Attachment, hasFailed: Boolean, onFailed: (Boolean) -> Unit) =
    if (hasFailed) LoadError("無法顯示這個檔案，請重試", { onFailed(false) })
    else VideoPlayer(attachment.url, attachment.name, Modifier.fillMaxSize(), onFailed = { onFailed(true) })

@Composable
private fun Download(attachment: Attachment, files: AttachmentViewModel, modifier: Modifier = Modifier) {
    val saving = remember(attachment.url) { files.saving() }
    val progress by saving.state.collectAsStateWithLifecycle()
    val choose = rememberLauncherForActivityResult(CreateDocument("${attachment.kind.name.lowercase()}/*")) { place ->
        if (place != null) files.save(attachment, place, saving)
    }
    Column(modifier.padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Button("下載", { choose.launch(attachment.name) }, look = Look.Quiet, isBusy = progress.isBusy, hasFailed = progress.notice != null, isSmall = true)
        ErrorText(progress.notice)
    }
}

@Composable
private fun AudioAttachment(attachment: Attachment, files: AttachmentViewModel) {
    val voice = LocalVoice.current
    if (isLost(attachment, files, voice.failed == attachment.url)) return Lost()
    Column {
        AudioPlayer(attachment.url, attachment.name, attachment.seconds ?: 0.0)
        Dim(attachment.name)
        if (voice.failed == attachment.url) {
            Button("無法載入，重試", { voice.toggle(attachment.url) }, look = Look.Quiet, isSmall = true)
            Download(attachment, files)
        }
    }
}
