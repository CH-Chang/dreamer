package app.dreamer.account

import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.AiPath
import app.dreamer.engraving.Picture
import app.dreamer.ui.Page
import app.dreamer.ui.PageHead

@Composable
fun AiStep() = Page(Picture.Sky()) {
    val guide = hiltViewModel<AiGuideViewModel>()
    val connection = hiltViewModel<ConnectionViewModel>()
    val place by guide.place.collectAsStateWithLifecycle()
    val findings by guide.findings.collectAsStateWithLifecycle()
    val leave = {
        guide.finish()
        connection.finishAiOffer()
    }
    GoogleWishes()
    BackHandler(place.path != AiPath.Choose && findings == null) { guide.go(AiPath.Choose) }
    PageHead("AI 設定", note = "可以先略過，之後在設定裡再做。不用 AI 也能寫日記。")
    AiGuideContent(guide, done = "前往日曆", onDone = leave, onSkip = leave)
}
