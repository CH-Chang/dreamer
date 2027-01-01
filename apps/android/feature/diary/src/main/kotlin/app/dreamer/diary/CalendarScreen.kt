package app.dreamer.diary

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Loaded
import app.dreamer.engraving.LocalScene
import app.dreamer.engraving.Picture
import app.dreamer.engraving.coverOf
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.IconButton
import app.dreamer.ui.LoadError
import app.dreamer.ui.Page
import app.dreamer.ui.Type
import app.dreamer.ui.settling
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.launch

private val numerals = listOf("一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二")

@Composable
fun CalendarScreen() {
    val viewModel = hiltViewModel<CalendarViewModel>()
    val days by viewModel.days.collectAsStateWithLifecycle()
    val loaded by viewModel.content.collectAsStateWithLifecycle()
    LifecycleResumeEffect(Unit) {
        viewModel.followToday()
        onPauseOrDispose { }
    }
    val content = (loaded as? Loaded.Ready)?.value
    var held by remember { mutableStateOf<Pair<YearMonth, MonthContent>?>(null) }
    val shown = held?.takeIf { it.first == days.month }?.second ?: content ?: MonthContent()
    val dreams = content?.days?.get(days.selected)?.dreams.orEmpty()

    val scroll = rememberScrollState()
    val scope = rememberCoroutineScope()
    val scene = LocalScene.current
    val places = remember(days.month) { HashMap<LocalDate, Offset>() }
    val panel = remember { mutableFloatStateOf(0f) }
    val height = LocalWindowInfo.current.containerSize.height
    fun bringUp(y: Float) = scope.launch { scroll.animateScrollTo(scroll.value + (y - height * 0.4f).toInt()) }

    val cover = dreams.firstOrNull()?.let { dream -> remember(dream) { coverOf(dream.title, dream.description, dream.id) } }
    Page(Picture.Sky(cover, content?.count, days.selected), scroll = scroll) {
        Column {
            MonthHead(days, viewModel::move)
            MonthGrid(
                days = days,
                content = shown.days,
                isLoading = loaded == Loaded.Waiting,
                places = places,
                onSelect = { date ->
                    viewModel.select(date)
                    if (panel.floatValue > height * 0.62f) bringUp(panel.floatValue)
                },
                onMove = viewModel::move,
            )
        }
        Column(
            modifier = Modifier.fillMaxWidth().onGloballyPositioned { panel.floatValue = it.positionInWindow().y },
            verticalArrangement = Arrangement.spacedBy(24.dp),
        ) {
            val failure = loaded as? Loaded.Failed
            if (failure != null) LoadError(failure.notice, viewModel::reload)
            else DayDreams(
                date = days.selected,
                dreams = dreams,
                isLoaded = content != null,
                viewModel = viewModel,
                scroll = scroll,
                onSending = { isSending -> held = if (isSending) days.month to shown else null },
                onSaved = { date ->
                    val place = places[date] ?: return@DayDreams
                    if (place.y in 0f..height.toFloat()) scene.pulse(place, 0.8)
                    else scope.launch {
                        bringUp(place.y).join()
                        places[date]?.let { scene.pulse(it, 0.8) }
                    }
                },
            )
            SearchBox()
        }
    }
}

@Composable
private fun MonthHead(days: Days, onMove: (Long) -> Unit) = Row(
    modifier = Modifier.fillMaxWidth().padding(bottom = 16.dp),
    horizontalArrangement = Arrangement.SpaceBetween,
    verticalAlignment = Alignment.Bottom,
) {
    Column {
        Dim("${days.month.year} 年")
        Heading("${numerals[days.month.monthValue - 1]}月", Modifier.settling(days.month), Type.title)
    }
    Row(Modifier.offset(x = 12.dp)) {
        IconButton(Glyph.Prev, "上個月", { onMove(-1) })
        IconButton(Glyph.Next, "下個月", { onMove(1) }, isEnabled = days.canMoveOn)
    }
}
