package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import app.dreamer.data.DAILY_SUGGESTIONS
import app.dreamer.ui.Heading
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Place
import app.dreamer.ui.Text
import app.dreamer.ui.Type

private val steps = listOf(
    "每天最多遇見 $DAILY_SUGGESTIONS 個夢境相像的人。先看到的只有代號、年齡範圍、地區、性別和都夢見過的意象。",
    "雙方都想聊，才會開始匿名聊天。聊得越多，就越認識對方。",
    "最後兩人都願意，才會看到彼此的名字和個人頁。",
)

private const val PRIVACY =
    "只用你公開的夢來比對，夢的文字會交給 Cloudflare 的 AI 計算相像程度。私人的夢不會用到。隨時可以離開，下面的資料會立刻刪除。詳情寫在"

@Composable
internal fun MatchIntro(viewModel: MatchViewModel, desk: MatchDesk, modifier: Modifier = Modifier) = Column(modifier, Arrangement.spacedBy(32.dp)) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Heading("夢友")
        Constellation(MATCH_SEED, 3, Modifier.widthIn(max = 384.dp))
        Text("有人和你作著相像的夢。")
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            steps.forEachIndexed { index, step ->
                Row {
                    Text("${index + 1}", Modifier.width(28.dp), color = LocalPalette.current.accent)
                    Text(step, Modifier.weight(1f))
                }
            }
        }
        PrivacyNote()
    }
    MatchForm(null, "加入夢友", viewModel, desk)
}

@Composable
private fun PrivacyNote() {
    val navigator = LocalNavigator.current
    val palette = LocalPalette.current
    val note = remember(navigator, palette) {
        val style = TextLinkStyles(SpanStyle(palette.accent, textDecoration = TextDecoration.Underline))
        buildAnnotatedString {
            append(PRIVACY)
            withLink(LinkAnnotation.Clickable("privacy", style) { navigator.go(Place.Privacy) }) { append("隱私權聲明") }
            append("。")
        }
    }
    Text(note, style = Type.small, color = palette.dim)
}
