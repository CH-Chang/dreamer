package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import app.dreamer.data.AiFinding
import app.dreamer.data.AiReadiness
import app.dreamer.data.GooglePage
import app.dreamer.data.ModelKind
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.Icon
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Text
import app.dreamer.ui.openPage

private val ModelKind.work
    get() = when (this) {
        ModelKind.Text -> "命名和潤飾"
        ModelKind.Comic -> "漫畫"
        ModelKind.Video -> "影片"
    }

@Composable
internal fun Findings(findings: List<AiFinding>) = Stack(8.dp) {
    val palette = LocalPalette.current
    for ((kind, state) in findings) Row(
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        when (state) {
            AiReadiness.Ready -> Icon(Glyph.Check, color = palette.accent)
            AiReadiness.Billing -> Icon(Glyph.More, color = palette.dim)
            AiReadiness.Missing -> Icon(Glyph.Close, color = palette.warn)
        }
        Text(kind.work)
        Soft(
            when (state) {
                AiReadiness.Ready -> "可以使用"
                AiReadiness.Billing -> "需要帳單"
                AiReadiness.Missing -> "這把金鑰目前沒有可用的模型"
            },
        )
    }
    if (findings.any { it.state == AiReadiness.Billing }) {
        Dim("漫畫和影片沒有免費額度，專案開啟帳單後才能製作。免費的測試看不出帳單狀態，已經開啟的話可以直接使用。")
        GoogleLink("開啟帳單設定", GooglePage.Projects)
    }
}

@Composable
internal fun GoogleLink(label: String, page: GooglePage) {
    val context = LocalContext.current
    Button(label, { context.openPage(page.url) }, Modifier.offset(x = (-10).dp), Look.Quiet, Glyph.Open)
}
