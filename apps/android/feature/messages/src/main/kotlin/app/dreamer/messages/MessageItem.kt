package app.dreamer.messages

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.AttachmentKind
import app.dreamer.data.Message
import app.dreamer.data.Talk
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.IconButton
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.clockTime

private val theirs = RoundedCornerShape(8.dp, 8.dp, 8.dp, 2.dp)
private val mine = RoundedCornerShape(8.dp, 8.dp, 2.dp, 8.dp)

@Composable
private fun Saying(
    isMine: Boolean,
    isFramed: Boolean,
    modifier: Modifier = Modifier,
    isPending: Boolean = false,
    options: (@Composable () -> Unit)? = null,
    meta: @Composable () -> Unit,
    content: @Composable ColumnScope.() -> Unit,
) = Box(modifier.fillMaxWidth(), if (isMine) Alignment.CenterEnd else Alignment.CenterStart) {
    val palette = LocalPalette.current
    Column(
        modifier = Modifier.fillMaxWidth(0.88f).widthIn(max = 544.dp),
        horizontalAlignment = if (isMine) Alignment.End else Alignment.Start,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (isMine) options?.invoke()
            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .alpha(if (isPending) 0.75f else 1f)
                    .background(if (isMine) palette.bubbleMine else palette.bubble, if (isMine) mine else theirs)
                    .padding(horizontal = if (isFramed) 6.dp else 14.dp, vertical = if (isFramed) 6.dp else 8.dp)
                    .semantics { contentDescription = if (isMine) "你說" else "對方說" },
                verticalArrangement = Arrangement.spacedBy(8.dp),
                content = content,
            )
            if (!isMine) options?.invoke()
        }
        FlowRow(
            modifier = Modifier.padding(start = 4.dp, end = 4.dp, top = 2.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) { meta() }
    }
}

private fun Modifier.underPicture(isFramed: Boolean) =
    if (isFramed) padding(start = 8.dp, end = 8.dp, bottom = 4.dp) else this

@Composable
internal fun SaidItem(
    message: Message,
    isRead: Boolean,
    talk: Talk<*>,
    files: AttachmentViewModel?,
    modifier: Modifier = Modifier,
    onOptions: () -> Unit,
) {
    val attachment = message.attachment
    val isFramed = attachment != null && attachment.kind != AttachmentKind.Audio
    Saying(
        isMine = message.isMine,
        isFramed = isFramed,
        modifier = modifier,
        options = { IconButton(Glyph.More, "訊息選項", onOptions, color = LocalPalette.current.faint) },
        meta = {
            Dim(clockTime(message.createdAt))
            if (isRead) Dim("已讀")
        },
    ) {
        val once = attachment?.once
        if (once != null) OncePhoto(message, once, talk)
        else if (attachment != null && files != null) AttachmentView(attachment, files)
        if (message.text.isNotEmpty()) MessageText(message.text, files, Modifier.underPicture(isFramed))
    }
}

@Composable
internal fun LeavingItem(outgoing: Outgoing, model: TalkModel<*>, files: AttachmentViewModel?, modifier: Modifier = Modifier) {
    val id = outgoing.clientId
    val file = outgoing.file
    val isFramed = file != null && file.kind != AttachmentKind.Audio
    val retrying by model.retrying.state.collectAsStateWithLifecycle()
    Saying(
        isMine = true,
        isFramed = isFramed,
        modifier = modifier,
        isPending = outgoing.phase != Phase.Failed,
        meta = {
            when (outgoing.phase) {
                Phase.Uploading -> {
                    Progress(outgoing.percent)
                    Dim("${outgoing.percent}%")
                    Button("取消", { model.outbox.cancel(id) }, look = Look.Quiet, isSmall = true)
                }
                Phase.Sending -> Dim("傳送中")
                Phase.Failed -> {
                    ErrorText(retrying.notice ?: outgoing.error ?: "沒有送出")
                    Button(
                        label = "重試",
                        onClick = { model.retry(outgoing) },
                        look = Look.Quiet,
                        isBusy = retrying.isBusy,
                        hasFailed = true,
                        isSmall = true,
                    )
                    Button("移除", { model.outbox.discard(id) }, look = Look.Quiet, isSmall = true)
                }
            }
        },
    ) {
        if (file?.isOnce == true) OnceCover(isSealed = true, line = "送出後你也不能再看")
        else if (file != null) FilePreview(file)
        if (outgoing.text.isNotEmpty()) MessageText(outgoing.text, files, Modifier.underPicture(isFramed))
    }
}

@Composable
private fun Progress(percent: Int) {
    val palette = LocalPalette.current
    Box(
        Modifier.width(112.dp).height(4.dp).semantics { contentDescription = "上傳進度" }.drawBehind {
            drawRect(palette.edge)
            drawRect(palette.accent, size = Size(size.width * percent / 100, size.height))
        },
    )
}
