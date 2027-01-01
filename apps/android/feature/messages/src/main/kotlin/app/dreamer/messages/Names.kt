package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.dreamer.data.Gender
import app.dreamer.data.LAST_STAGE
import app.dreamer.data.MatchChat
import app.dreamer.data.Stranger
import app.dreamer.data.omenNames
import app.dreamer.data.regionNames
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.Icon
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Sigil
import app.dreamer.ui.Text
import app.dreamer.ui.Type

internal val Gender.glyph
    get() = when (this) {
        Gender.Female -> Glyph.Female
        Gender.Male -> Glyph.Male
        Gender.Nonbinary -> Glyph.Nonbinary
        Gender.Private -> Glyph.Veiled
    }

internal fun omenName(key: String) = omenNames[key] ?: key

private val opens = mapOf(1 to "讀到你們最像的夢", 2 to "知道對方常夢見什麼", 3 to "選擇認出彼此")

internal val MatchChat.progress
    get() = when {
        stage < LAST_STAGE -> "再聊 $left 個來回，就能${opens[stage]}"
        wantsReveal -> "等對方也想認出你"
        otherWantsReveal -> "對方想認出你"
        else -> "可以認出彼此了"
    }

@Composable
internal fun Facts(stranger: Stranger, modifier: Modifier = Modifier) {
    val palette = LocalPalette.current
    val place = listOfNotNull(stranger.ageBand.ifEmpty { null }, stranger.region?.let(regionNames::get)).joinToString("，")
    val gender = stranger.gender
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Dim(if (gender == null) place else "$place，", Modifier.weight(1f, fill = false), maxLines = 1)
        if (gender != null) {
            Icon(gender.glyph, size = 15.dp, color = palette.dim)
            Dim(gender.label, maxLines = 1)
        }
    }
}

@Composable
internal fun Omens(label: String, omens: List<String>, modifier: Modifier = Modifier) {
    if (omens.isEmpty()) return
    val palette = LocalPalette.current
    FlowRow(modifier.semantics { contentDescription = label }, Arrangement.spacedBy(16.dp), Arrangement.spacedBy(4.dp)) {
        for (omen in omens) Row(Modifier.heightIn(min = 32.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            Sigil(omenName(omen), color = palette.accent)
            Text(omenName(omen), style = Type.small, color = palette.accent)
        }
    }
}
