package app.dreamer.account

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.dreamer.engraving.Picture
import app.dreamer.ui.Dim
import app.dreamer.ui.Heading
import app.dreamer.ui.LazyPage
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.PageHead
import app.dreamer.ui.Rule
import app.dreamer.ui.Side
import app.dreamer.ui.Text
import app.dreamer.ui.Type

internal const val OPERATOR = "CHH Software"
internal const val CONTACT = "[ch.chang.software@gmail.com](mailto:ch.chang.software@gmail.com)"
internal const val MINIMUM_AGE = 18
internal const val EFFECTIVE = "2027 年 1 月 1 日起生效"

internal val ageRules = listOf(
    "年滿 $MINIMUM_AGE 歲才能使用夢貘，因為它使用的 AI 服務只開放給成年人。",
    "第一次登入時會請你確認年齡並同意條款，確認的時間會記在你的帳號裡。",
)

internal class Chapter(val title: String, val paragraphs: List<String>) {
    constructor(title: String, vararg paragraphs: String) : this(title, paragraphs.asList())
}

@Composable
internal fun Reading(title: String, lead: String, chapters: List<Chapter>, note: String? = null) {
    val navigator = LocalNavigator.current
    val palette = LocalPalette.current
    val side = Modifier.padding(horizontal = Side)
    LazyPage(Picture.Sky(), 32.dp) {
        item { PageHead(title, side, onBack = navigator::back, back = "回上一頁") }
        item { Text(lead, side, Type.tale, palette.accentBright) }
        items(chapters.size) { index ->
            val chapter = chapters[index]
            Column(side) {
                Rule(Modifier.padding(bottom = 32.dp))
                Heading(chapter.title)
                for (paragraph in chapter.paragraphs) {
                    Marked(paragraph, Modifier.padding(top = 8.dp), Type.tale, palette.dim)
                }
            }
        }
        if (note != null) item { Dim(note, side) }
    }
}
