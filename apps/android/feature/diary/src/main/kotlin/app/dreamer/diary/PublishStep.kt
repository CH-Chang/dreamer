package app.dreamer.diary

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Category
import app.dreamer.data.Draft
import app.dreamer.data.Dream
import app.dreamer.data.Loaded
import app.dreamer.data.Visibility
import app.dreamer.engraving.LocalCalm
import app.dreamer.engraving.LocalScene
import app.dreamer.ui.Button
import app.dreamer.ui.DreamOptions
import app.dreamer.ui.ErrorText
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.WritingField
import app.dreamer.ui.settling
import app.dreamer.ui.stickToFoot
import java.time.LocalDate
import kotlinx.coroutines.launch

private val sendOff = CubicBezierEasing(0.45f, 0.05f, 0.4f, 1f)
private val sink = CubicBezierEasing(0.5f, 0f, 0.7f, 1f)

@Composable
internal fun PublishStep(
    date: LocalDate,
    draft: Draft,
    categories: Loaded<List<Category>>,
    viewModel: CalendarViewModel,
    scroll: ScrollState,
    onBack: () -> Unit,
    onSending: (Boolean) -> Unit,
    onSaved: (Dream) -> Unit,
) {
    val sending by viewModel.sending.collectAsStateWithLifecycle()
    var sent by remember { mutableStateOf<Draft?>(null) }
    val shown = sent ?: draft
    val isBusy = sent != null || sending[date]?.isBusy == true
    val notice = sending[date]?.notice?.takeIf { sent == null }
    val label = if (shown.visibility == Visibility.Private) "收進日記" else "發布"
    val scope = rememberCoroutineScope()
    val scene = LocalScene.current
    val isCalm = LocalCalm.current
    val haptics = LocalHapticFeedback.current
    val view = remember { BringIntoViewRequester() }
    val leaving = remember { Animatable(0f) }
    var center by remember { mutableStateOf(Offset.Zero) }

    BackHandler(!isBusy, onBack)
    LaunchedEffect(Unit) { view.bringIntoView() }

    fun save() = scope.launch {
        sent = draft
        onSending(true)
        val dream = viewModel.save(date)
        if (dream != null) {
            haptics.performHapticFeedback(HapticFeedbackType.Confirm)
            if (!isCalm) {
                val isPublic = dream.visibility == Visibility.Public
                launch { leaving.animateTo(1f, if (isPublic) tween(900, 300, sendOff) else tween(1150, 300, sink)) }
                scene.fly(center)
            }
            onSaved(dream)
        } else {
            sent = null
        }
        onSending(false)
    }

    Column(
        modifier = Modifier.bringIntoViewRequester(view).semantics { paneTitle = "發布夢境" },
        verticalArrangement = Arrangement.spacedBy(24.dp),
    ) {
        if (notice != null) WritingField(rememberDescription(date, draft, viewModel), 4)
        else Letter(
            text = shown.description.trim(),
            isPublic = shown.visibility != Visibility.Private,
            leaving = { leaving.value },
            modifier = Modifier.settling(Unit, 500).onGloballyPositioned { center = it.boundsInWindow().center },
        )
        DreamOptions(
            visibility = shown.visibility ?: Visibility.Public,
            kind = shown.kind,
            tags = shown.tags,
            categories = (categories as? Loaded.Ready)?.value.orEmpty(),
            modifier = Modifier.settling(Unit, 500, 40),
            isEnabled = !isBusy,
            hasTags = categories !is Loaded.Failed,
            onVisibility = { value -> viewModel.changeDraft(date) { it.copy(visibility = value) } },
            onKind = { value -> viewModel.changeDraft(date) { it.copy(kind = value) } },
            onTags = { value -> viewModel.changeDraft(date) { it.copy(tags = value) } },
        )
        Column(
            modifier = Modifier
                .stickToFoot(scroll)
                .fillMaxWidth()
                .background(LocalPalette.current.ground)
                .padding(vertical = 12.dp)
                .settling(Unit, 500, 80),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            ErrorText(notice?.let { "$it。文字還在這裡，請再按一次「$label」。" })
            Button(
                label, { save() }, Modifier.fillMaxWidth(),
                isBusy = isBusy, isEnabled = draft.description.isNotBlank(), hasFailed = notice != null,
            )
            Button("再改一下", onBack, Modifier.fillMaxWidth(), Look.Quiet, isEnabled = !isBusy)
        }
    }
}

@Composable
private fun Letter(text: String, isPublic: Boolean, leaving: () -> Float, modifier: Modifier) {
    val palette = LocalPalette.current
    val window = LocalWindowInfo.current.containerSize
    Text(
        text = buildAnnotatedString {
            withStyle(SpanStyle(palette.accent)) { append(text.take(1)) }
            append(text.drop(1))
        },
        modifier = modifier
            .fillMaxWidth()
            .graphicsLayer {
                val age = leaving()
                transformOrigin = TransformOrigin(0.5f, 0f)
                if (isPublic) {
                    translationX = -0.12f * window.width * age
                    translationY = -0.3f * window.height * age
                    rotationZ = -9 * age
                    alpha = 1 - age
                }
                else translationY = 110.dp.toPx() * age
                val shrink = if (isPublic) 0.6f else 0.04f
                scaleX = 1 - shrink * age
                scaleY = scaleX
            }
            .drawWithContent {
                if (isPublic) drawContent()
                else clipRect(bottom = size.height * (1 - leaving())) { this@drawWithContent.drawContent() }
            }
            .drawBehind {
                val line = Size(size.width, 1.dp.toPx())
                drawRect(palette.accent, size = line)
                drawRect(palette.accent, Offset(0f, size.height - line.height), line)
            }
            .padding(vertical = 16.dp),
        style = Type.tale,
        maxLines = 5,
    )
}
