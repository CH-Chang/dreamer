package app.dreamer.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.maxLengthTrim
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.dp
import app.dreamer.data.Category
import app.dreamer.data.DreamKind
import app.dreamer.data.Visibility
import app.dreamer.engraving.LocalScene
import kotlin.random.Random
import kotlinx.coroutines.flow.drop

const val MAX_TEXT = 50_000

val visibilityChoices = listOf(
    Choice(Visibility.Public, "公開", "任何人都能看到這個夢、作品和留言，不需要登入。"),
    Choice(Visibility.Private, "私人", "只有你看得到。"),
)

val kindChoices = listOf(Choice(DreamKind.Night, "夜裡"), Choice(DreamKind.Nap, "午睡"))

fun summaryOf(kind: DreamKind, visibility: Visibility) =
    "${kindChoices.first { it.value == kind }.label} · ${visibilityChoices.first { it.value == visibility }.label}"

private val ruledStyle = Type.tale.copy(
    lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None),
)

@Composable
fun WritingField(
    state: TextFieldState,
    lines: Int,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    isReadOnly: Boolean = false,
) {
    val palette = LocalPalette.current
    val scene = LocalScene.current
    val source = remember { MutableInteractionSource() }
    val isFocused by source.collectIsFocusedAsState()
    var foot by remember { mutableStateOf(Offset.Zero to 0f) }
    val lineHeight = with(LocalDensity.current) { ruledStyle.lineHeight.toPx() }
    LaunchedEffect(state) {
        snapshotFlow { state.text.toString() }.drop(1).collect {
            val (left, width) = foot
            scene.pulse(Offset(left.x + Random.nextFloat() * width, left.y), 0.25)
        }
    }
    Column(modifier) {
        Text("夢境內容", Modifier.padding(bottom = 4.dp), Type.small, if (isFocused) palette.accent else palette.dim)
        BasicTextField(
            state = state,
            modifier = Modifier
                .fillMaxWidth()
                .onGloballyPositioned {
                    val bounds = it.boundsInWindow()
                    foot = bounds.bottomLeft to bounds.width
                }
                .underlined(isFocused)
                .drawBehind {
                    var y = lineHeight
                    while (y < size.height - 1) {
                        drawLine(palette.line, Offset(0f, y), Offset(size.width, y), 1.dp.toPx())
                        y += lineHeight
                    }
                }
                .semantics { contentDescription = "夢境內容" },
            readOnly = isReadOnly,
            inputTransformation = InputTransformation.maxLengthTrim(MAX_TEXT),
            textStyle = ruledStyle.copy(color = palette.fore),
            lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = lines),
            interactionSource = source,
            cursorBrush = SolidColor(palette.accent),
            decorator = { field ->
                Box {
                    if (state.text.isEmpty()) Text(placeholder, style = ruledStyle, color = palette.faint)
                    field()
                }
            },
        )
    }
}

@Composable
fun DreamOptions(
    visibility: Visibility,
    kind: DreamKind,
    tags: List<String>,
    categories: List<Category>,
    modifier: Modifier = Modifier,
    isEnabled: Boolean = true,
    hasTags: Boolean = true,
    onVisibility: (Visibility) -> Unit,
    onKind: (DreamKind) -> Unit,
    onTags: (List<String>) -> Unit,
) = Column(modifier, Arrangement.spacedBy(24.dp)) {
    if (LocalCapabilities.current.visibility) ChoiceGroup("誰看得到", visibility, visibilityChoices, isEnabled = isEnabled, onChange = onVisibility)
    else Dim("這個夢存在你的 Google 雲端硬碟，只有你看得到。")
    ChoiceGroup("什麼時候夢見的", kind, kindChoices, isEnabled = isEnabled, onChange = onKind)
    TagInput(tags, categories, if (hasTags) null else "標籤載入失敗，請稍後再試", isEnabled, onTags)
}

@Composable
private fun TagInput(selected: List<String>, categories: List<Category>, error: String?, isEnabled: Boolean, onChange: (List<String>) -> Unit) {
    val query = rememberTextFieldState()
    val source = remember { MutableInteractionSource() }
    val isFocused by source.collectIsFocusedAsState()
    var active by remember(query.text.toString(), selected) { mutableIntStateOf(-1) }
    val keyword = query.text.toString().trimStart('#', '＃').trim()
    val matches = categories.filter { it.id !in selected && it.name.contains(keyword, ignoreCase = true) }
    val choose = { category: Category ->
        onChange(selected + category.id)
        query.clearText()
    }
    fun press(key: Key): Boolean {
        when (key) {
            Key.Backspace -> if (query.text.isEmpty() && selected.isNotEmpty()) onChange(selected.dropLast(1)) else return false
            Key.Enter -> matches.getOrNull(active.coerceAtLeast(0))?.let(choose)
            Key.DirectionDown -> active = (active + 1).coerceAtMost(matches.lastIndex)
            Key.DirectionUp -> active = (active - 1).coerceAtLeast(0)
            else -> return false
        }
        return true
    }
    Column {
        Dim("標籤", Modifier.padding(bottom = 4.dp))
        val chosen = categories.filter { it.id in selected }
        if (chosen.isNotEmpty()) FlowRow(Modifier.padding(bottom = 8.dp), Arrangement.spacedBy(8.dp)) {
            for (category in chosen) Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                val palette = LocalPalette.current
                CategoryIcon(category.icon, category.name, color = palette.accent)
                Text(category.name, style = Type.small, color = palette.accent)
                IconButton(Glyph.Close, "移除標籤 ${category.name}", { onChange(selected - category.id) }, isEnabled = isEnabled)
            }
        }
        Field(
            state = query,
            modifier = Modifier.onKeys { query.composition == null && press(it.key) },
            name = "標籤",
            placeholder = if (selected.isEmpty()) "# 輸入標籤名稱" else "",
            error = error,
            isEnabled = isEnabled,
            source = source,
        )
        AnimatedVisibility(isFocused && matches.isNotEmpty()) {
            FlowRow(Modifier.padding(top = 8.dp), Arrangement.spacedBy(8.dp)) {
                matches.forEachIndexed { index, category -> Chip(
                    label = category.name,
                    isSelected = index == active,
                    isOutlined = true,
                    onClick = { choose(category) },
                ) { CategoryIcon(category.icon, category.name, color = hued(category.color)) } }
            }
        }
    }
}
