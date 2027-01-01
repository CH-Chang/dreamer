package app.dreamer.account

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.AiFinding
import app.dreamer.data.AiPath
import app.dreamer.data.GooglePage
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.RowFrame
import app.dreamer.ui.Rows
import app.dreamer.ui.Sheet
import app.dreamer.ui.Text
import app.dreamer.ui.Type

private class Step(val text: String, val link: Pair<String, GooglePage>? = null)

private val keySteps = listOf(
    Step("開啟 Google AI Studio 的金鑰頁。", "開啟 AI Studio" to GooglePage.Keys),
    Step("用要付費的 Google 帳號登入，並同意 Google 的條款。"),
    Step("列表裡有金鑰就用那一把。沒有的話，按「Create API key」建立。"),
    Step("複製整串金鑰，再回到這裡。"),
    Step(
        "想做漫畫或影片，到專案頁按「Set up billing」開啟帳單，通常要先預付至少 5 美元。只用文字可以跳過。",
        "開啟專案頁" to GooglePage.Projects,
    ),
    Step("貼上金鑰並測試。"),
)
private val projectSteps = listOf(
    Step("登入 Google Cloud，輸入專案名稱，按「Create」。", "建立專案" to GooglePage.NewProject),
    Step("在帳單頁找到這個專案，用「Change billing」連結帳單帳戶。", "開啟帳單頁" to GooglePage.ProjectBilling),
    Step("選擇這個專案，按「Enable」啟用 Agent Platform API。", "開啟 API 頁" to GooglePage.ProjectApi),
    Step("在歡迎頁上方選擇專案，複製專案 ID。", "開啟歡迎頁" to GooglePage.ProjectId),
    Step("貼上專案 ID 並測試。"),
)
private const val LANGUAGE_NOTE = "按鈕名稱可能隨 Google 的語言不同。"
private val keyNotes = listOf(
    "使用免費額度時，Google 可能用你的夢改善產品，也可能由人工審閱。開啟帳單後就不會用來改善產品。",
    "儲存新的夢時，會自動送出文字取標題。",
    "Google 的條款寫明，Gemini API 是給開發者用在專業或商業用途，不是給一般消費者。貼上金鑰前請先看過條款。",
    "在歐洲經濟區、瑞士和英國，只能使用付費方案。",
    LANGUAGE_NOTE,
)

@Composable
internal fun AiGuideSheet() {
    val viewModel = hiltViewModel<AiGuideViewModel>()
    val isOpen by viewModel.isOpen.collectAsStateWithLifecycle()
    Sheet(isOpen, viewModel::close, "AI 設定") { AiGuideContent(viewModel, "完成", viewModel::finish) }
}

@Composable
internal fun AiGuideContent(viewModel: AiGuideViewModel, done: String, onDone: () -> Unit, onSkip: (() -> Unit)? = null) {
    val place by viewModel.place.collectAsStateWithLifecycle()
    val findings by viewModel.findings.collectAsStateWithLifecycle()
    val found = findings
    BackHandler(place.path != AiPath.Choose && found == null) { viewModel.go(AiPath.Choose) }
    when {
        found != null -> Result(found, done, onDone)
        place.path == AiPath.Key -> Steps(keySteps, keyNotes, viewModel, { KeyForm(viewModel) }) {
            GoogleLink("Gemini API 條款", GooglePage.Terms)
        }
        place.path == AiPath.Project ->
            Steps(projectSteps, listOf(LANGUAGE_NOTE), viewModel, { ProjectForm(place.project, viewModel) })
        else -> Choices(viewModel::go, onSkip)
    }
}

@Composable
private fun Result(findings: List<AiFinding>, done: String, onDone: () -> Unit) = Stack(20.dp) {
    Text("設定完成，已經連上 Google。")
    Findings(findings)
    Dim("測試不會生成作品，也不收費。之後生成時若還缺什麼，會再告訴你怎麼做。")
    Button(done, onDone, Modifier.fillMaxWidth())
}

@Composable
private fun Choices(onGo: (AiPath) -> Unit, onSkip: (() -> Unit)?) = Stack(20.dp) {
    Text("AI 可以替夢命名、潤飾文字，也能畫成漫畫、做成影片。費用由 Google 直接向你的帳號收取。")
    Rows {
        RowFrame({ onGo(AiPath.Key) }) {
            Stack(4.dp) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Gemini API 金鑰")
                    Text("推薦", style = Type.small, color = LocalPalette.current.accentBright)
                }
                Dim("步驟較少。命名和潤飾有免費額度，漫畫和影片要付費。")
            }
        }
        RowFrame({ onGo(AiPath.Project) }) {
            Stack(4.dp) {
                Text("我的 GCP 專案")
                Dim("適合用過 Google Cloud 的人。費用依 Google Cloud 的價格計算。")
            }
        }
    }
    if (onSkip != null) Button("先略過", onSkip, Modifier.offset(x = (-10).dp), Look.Quiet)
}

@Composable
private fun Steps(
    steps: List<Step>,
    notes: List<String>,
    viewModel: AiGuideViewModel,
    form: @Composable () -> Unit,
    more: @Composable () -> Unit = {},
) = Stack(20.dp) {
    Stack(14.dp) {
        steps.forEachIndexed { index, step ->
            Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                Text("${index + 1}", color = LocalPalette.current.accent)
                Column {
                    Text(step.text)
                    step.link?.let { (label, page) -> GoogleLink(label, page) }
                    if (index == steps.lastIndex) form()
                }
            }
        }
    }
    Bullets(notes)
    Column {
        Button("換一種方式", { viewModel.go(AiPath.Choose) }, Modifier.offset(x = (-10).dp), Look.Quiet)
        more()
    }
}

@Composable
internal fun Bullets(notes: List<String>) = Stack(6.dp) {
    for (note in notes) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Dim("•")
        Dim(note)
    }
}
