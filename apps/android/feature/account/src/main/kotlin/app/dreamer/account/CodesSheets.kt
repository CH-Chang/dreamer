package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Rule
import app.dreamer.ui.Sheet
import app.dreamer.ui.SheetFor
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.share

@Composable
internal fun CodesSheet(viewModel: SecurityViewModel) {
    val codes by viewModel.codes.collectAsStateWithLifecycle()
    var isLeaving by remember(codes.shown) { mutableStateOf(false) }
    SheetFor(codes.shown, { isLeaving = true }, { "存好備用碼" }, isAlert = true) {
        Codes(it, isLeaving, viewModel::forgetCodes)
    }
}

@Composable
private fun Codes(codes: List<String>, isLeaving: Boolean, onClose: () -> Unit) = Stack(20.dp) {
    val context = LocalContext.current
    val text = codes.joinToString("\n")
    Soft("手機遺失或換手機時，用其中一組就能登入，每一組只能用一次。它們只會顯示這一次，請存在手機以外的地方。")
    Rule()
    SelectionContainer {
        Stack(10.dp) {
            for (pair in codes.chunked(2)) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(16.dp)) {
                for (code in pair) Text(code, Modifier.weight(1f), Type.body.copy(letterSpacing = 0.4.sp), align = TextAlign.Center)
            }
        }
    }
    Rule()
    FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        CopyButton(text, "複製")
        Button(
            label = "分享",
            onClick = { context.share("夢貘的備用碼，每一組只能用一次。\n\n$text\n") },
            look = Look.Ghost,
            glyph = Glyph.Share,
            isSmall = true,
        )
    }
    if (isLeaving) {
        val warning = "關閉後就看不到這些備用碼了。之後可以在帳號安全重新產生。"
        Text(warning, style = Type.small, color = LocalPalette.current.warn)
    }
    Actions {
        if (isLeaving) Button("不存，直接關閉", onClose, look = Look.Quiet)
        Button("我已經存好", onClose)
    }
}

@Composable
internal fun MissingCodesSheet(isMissing: Boolean, viewModel: SecurityViewModel) {
    val question by viewModel.question.collectAsStateWithLifecycle()
    val codes by viewModel.codes.collectAsStateWithLifecycle()
    Sheet(isMissing && question == null && codes.shown == null, viewModel::forgetCodes, "備用碼還沒存好", isAlert = true) {
        Stack(20.dp) {
            val doing = rememberDoing(viewModel)
            Soft("兩步驟驗證已經開啟，但你還沒看到新的備用碼。現在產生並存好，手機遺失時才登入得了。")
            Dim("用驗證器 App 確認時，請等它換下一組數字。")
            ErrorText(doing.error)
            Actions {
                Button("之後再說", viewModel::forgetCodes, look = Look.Quiet)
                DoingButton("產生備用碼", doing) { doing.run(viewModel::renewCodes) }
            }
        }
    }
}
