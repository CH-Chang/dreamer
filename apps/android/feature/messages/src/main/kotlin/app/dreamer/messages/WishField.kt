package app.dreamer.messages

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.dreamer.data.Gender
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.Icon
import app.dreamer.ui.Look
import app.dreamer.ui.Text
import app.dreamer.ui.TickRow

private val meetable = (Gender.entries - Gender.Private).map { Pick(it, it.label, it.glyph) }
private val everyone = Pick(Unit, "所有人", Glyph.Everyone)

@Composable
internal fun WishField(
    label: String,
    glyph: Glyph,
    value: List<Gender>?,
    notice: String? = null,
    onChange: (List<Gender>?) -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    var isAsking by rememberSaveable { mutableStateOf(false) }
    var hasRead by rememberSaveable { mutableStateOf(notice == null) }
    TickRow(value != null, {
        when {
            value != null -> onChange(null)
            hasRead -> onChange(emptyList())
            else -> isAsking = true
        }
    }) {
        Icon(glyph)
        Text(label)
    }
    AnimatedVisibility(isAsking) {
        Framed {
            Dim(notice.orEmpty(), Modifier.semantics { liveRegion = LiveRegionMode.Assertive })
            Actions {
                Button("先不要", { isAsking = false }, look = Look.Quiet, isSmall = true)
                Button(
                    label = "知道了，開啟",
                    onClick = {
                        hasRead = true
                        isAsking = false
                        onChange(emptyList())
                    },
                    isSmall = true,
                )
            }
        }
    }
    AnimatedVisibility(value != null) {
        val picked = value.orEmpty()
        Picks("${label}的對象", meetable, picked, all = everyone, onAll = { onChange(emptyList()) }) {
            onChange(picked.toggled(it))
        }
    }
}
