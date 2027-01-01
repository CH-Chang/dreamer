package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Loaded
import app.dreamer.data.Usage
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.PhaseMoon
import app.dreamer.ui.Rows
import app.dreamer.ui.Rule
import app.dreamer.ui.Skeleton
import app.dreamer.ui.Text
import app.dreamer.ui.Type

internal fun quotaPhase(used: Int, limit: Int) = if (limit > 0) (1 - used.toDouble() / limit).coerceAtLeast(0.0) / 2 else 0.0

@Composable
internal fun Quotas(viewModel: MeViewModel) = Rows {
    val comics by viewModel.comics.collectAsStateWithLifecycle()
    val videos by viewModel.videos.collectAsStateWithLifecycle()
    Quota("漫畫", comics, viewModel::reloadUsage)
    Quota("影片", videos, viewModel::reloadUsage)
}

@Composable
private fun Quota(label: String, usage: Loaded<Usage>, onRetry: () -> Unit) {
    when (usage) {
        Loaded.Waiting -> Skeleton(Modifier.fillMaxWidth().height(56.dp))
        is Loaded.Failed -> LoadError(usage.notice, onRetry)
        is Loaded.Ready -> Row(
            Modifier.fillMaxWidth().height(56.dp),
            Arrangement.spacedBy(8.dp),
            Alignment.CenterVertically,
        ) {
            Text(label, Modifier.width(44.dp), Type.small)
            Period("今天", usage.value.daily, usage.value.dailyLimit)
            Period("本月", usage.value.monthly, usage.value.monthlyLimit)
        }
    }
    Rule()
}

@Composable
private fun RowScope.Period(label: String, used: Int, limit: Int) = Row(
    Modifier.weight(1f),
    Arrangement.spacedBy(8.dp),
    Alignment.CenterVertically,
) {
    val palette = LocalPalette.current
    val text = buildAnnotatedString {
        append("$label ")
        withStyle(SpanStyle(palette.fore, fontWeight = FontWeight.Medium)) { append("$used / $limit") }
        append(" 剩 ${(limit - used).coerceAtLeast(0)}")
    }
    PhaseMoon(quotaPhase(used, limit))
    Text(text, style = Type.small, color = palette.dim)
}
