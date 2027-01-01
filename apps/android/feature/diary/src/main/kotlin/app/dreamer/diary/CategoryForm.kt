package app.dreamer.diary

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.graphics.toColorInt
import app.dreamer.data.Category
import app.dreamer.data.CategoryFields
import app.dreamer.data.Progress
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.CategoryIcon
import app.dreamer.ui.Corner
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Tide
import app.dreamer.ui.categoryGlyphs
import app.dreamer.ui.hued
import app.dreamer.ui.ink

private val colors = listOf(
    "#f0cf85" to "月金色",
    "#e2b49a" to "晚霞色",
    "#f2917a" to "珊瑚色",
    "#d68fa8" to "薔薇色",
    "#b69cd9" to "紫霧色",
    "#8da9dc" to "夜藍色",
    "#7cc4c0" to "湖青色",
    "#9bc49a" to "苔綠色",
    "#bfdc55" to "螢光綠",
    "#c4bfb0" to "銀灰色",
)

@Composable
internal fun CategoryForm(
    label: String,
    submit: String,
    category: Category?,
    progress: Progress,
    onSubmit: (CategoryFields) -> Unit,
    onCancel: (() -> Unit)? = null,
) = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    val name = rememberTextFieldState(category?.name.orEmpty())
    var color by rememberSaveable { mutableStateOf(category?.color?.ifEmpty { null } ?: colors[0].first) }
    var icon by rememberSaveable { mutableStateOf(category?.icon ?: categoryGlyphs[0].key) }
    val palette = LocalPalette.current
    val send = {
        val wanted = name.text.trim().toString()
        if (wanted.isNotEmpty()) onSubmit(CategoryFields(wanted, color, icon))
    }
    LaunchedEffect(progress.isDone) { if (progress.isDone && category == null) name.clearText() }
    Field(name, label = label, onSubmit = { send() })
    Swatches(colors, 5) { (value, title), cell ->
        val isChosen = value == color
        val ring = animateFloatAsState(if (isChosen) 1f else 0f, tween(280, easing = Tide), label = "swatch")
        Swatch(title, isChosen, cell, { color = value }) {
            Box(Modifier.size(20.dp).background(Color(value.toColorInt()), CircleShape), Alignment.Center) {
                Box(
                    Modifier
                        .requiredSize(28.dp)
                        .graphicsLayer {
                            alpha = ring.value
                            scaleX = 0.6f + 0.4f * ring.value
                            scaleY = scaleX
                        }
                        .border(2.dp, palette.accent, CircleShape),
                )
            }
        }
    }
    Swatches(categoryGlyphs, 4) { glyph, cell ->
        val isChosen = glyph.key == icon
        val ground = if (isChosen) cell.background(palette.accent.copy(alpha = 0.15f), Corner) else cell
        Swatch(glyph.label, isChosen, ground, { icon = glyph.key }) {
            CategoryIcon(glyph.key, glyph.label, color = if (isChosen) hued(color) else palette.dim)
        }
    }
    ErrorText(progress.notice)
    Actions {
        if (onCancel != null) Button("取消", onCancel, look = Look.Quiet, isEnabled = !progress.isBusy)
        Button(submit, send, isBusy = progress.isBusy, isEnabled = name.text.isNotBlank(), hasFailed = progress.notice != null)
    }
}

@Composable
private fun <T> Swatches(items: List<T>, columns: Int, item: @Composable (T, Modifier) -> Unit) =
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for (row in items.chunked(columns)) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
            for (value in row) item(value, Modifier.weight(1f))
        }
    }

@Composable
private fun Swatch(label: String, isChosen: Boolean, modifier: Modifier, onClick: () -> Unit, content: @Composable () -> Unit) {
    val palette = LocalPalette.current
    val grown = animateFloatAsState(if (isChosen) 1.15f else 1f, tween(280, easing = Tide), label = "swatch")
    Box(
        modifier = modifier
            .ink(depth = 0.95f, onClick = onClick)
            .height(44.dp)
            .border(1.dp, if (isChosen) palette.accent.copy(alpha = 0.4f) else palette.edge, Corner)
            .semantics {
                contentDescription = label
                selected = isChosen
            },
        contentAlignment = Alignment.Center,
    ) {
        Box(Modifier.graphicsLayer {
            scaleX = grown.value
            scaleY = grown.value
        }) { content() }
    }
}
