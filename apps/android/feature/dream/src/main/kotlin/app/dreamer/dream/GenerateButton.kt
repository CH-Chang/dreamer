package app.dreamer.dream

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.AiMode
import app.dreamer.data.ArtworkKind
import app.dreamer.data.Dream
import app.dreamer.data.Loaded
import app.dreamer.data.Progress
import app.dreamer.data.Usage
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Look
import app.dreamer.ui.Sheet
import app.dreamer.ui.Text

private enum class Offer(val kind: ArtworkKind, val label: String, val hint: String, val look: Look) {
    Comic(ArtworkKind.Comic, "生成漫畫", "約一分鐘，完成前請不要關閉夢貘", Look.Primary),
    Video(ArtworkKind.Video, "生成影片", "約數分鐘，可以稍後再回來看", Look.Ghost),
}

internal fun quotaText(usage: Usage): String {
    val today = (usage.dailyLimit - usage.daily).coerceAtLeast(0)
    val month = (usage.monthlyLimit - usage.monthly).coerceAtLeast(0)
    val left = "今日還有 $today 次，本月還有 $month 次"
    return when {
        usage.dailyLimit == 0 || usage.monthlyLimit == 0 -> "$left，目前沒有開放"
        month == 0 -> "$left，下個月再來"
        today == 0 -> "$left，明天再來"
        else -> left
    }
}

@Composable
internal fun GenerateButton(dream: Dream, viewModel: ArtViewModel) {
    var isOpen by remember { mutableStateOf(false) }
    val action = remember(dream.id) { viewModel.action() }
    val progress by action.state.collectAsStateWithLifecycle()
    val isCustom = LocalUser.current?.aiMode == AiMode.Custom
    Button("生成", { isOpen = true }, Modifier.fillMaxWidth(), glyph = Glyph.Comic)
    Sheet(isOpen, { isOpen = false }, "把夢變成作品") {
        Text("作品會存進你的 Google Drive，第一次會請你授權。", Modifier.padding(bottom = 24.dp), color = LocalPalette.current.dim)
        Column(Modifier.padding(bottom = 8.dp), Arrangement.spacedBy(24.dp)) {
            for (offer in Offer.entries) {
                OfferItem(offer, isCustom, progress, viewModel) {
                    action.run {
                        if (viewModel.generate(dream, offer.kind)) isOpen = false
                    }
                }
            }
        }
        ErrorText(progress.notice)
    }
}

@Composable
private fun OfferItem(offer: Offer, isCustom: Boolean, progress: Progress, viewModel: ArtViewModel, onStart: () -> Unit) =
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        val usage = if (isCustom) null else viewModel.usage.getValue(offer.kind).collectAsStateWithLifecycle().value
        Button(
            label = offer.label,
            onClick = onStart,
            modifier = Modifier.fillMaxWidth(),
            look = offer.look,
            isBusy = progress.isBusy,
            isEnabled = (usage as? Loaded.Ready)?.value?.isSpent != true,
            hasFailed = progress.notice != null,
        )
        when (usage) {
            null -> Unit
            is Loaded.Ready -> Dim(quotaText(usage.value))
            is Loaded.Failed -> Dim(usage.notice)
            Loaded.Waiting -> Dim("正在查詢剩餘次數")
        }
        Dim(offer.hint)
    }
