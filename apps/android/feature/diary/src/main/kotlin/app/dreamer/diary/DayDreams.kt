package app.dreamer.diary

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Dream
import app.dreamer.data.Loaded
import app.dreamer.engraving.phaseName
import app.dreamer.engraving.phaseOf
import app.dreamer.social.TitleChoices
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.DreamListSkeleton
import app.dreamer.ui.DreamPreview
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.Rule
import app.dreamer.ui.dateLabel
import app.dreamer.ui.settling
import java.time.LocalDate

@Composable
internal fun DayDreams(
    date: LocalDate,
    dreams: List<Dream>,
    isLoaded: Boolean,
    viewModel: CalendarViewModel,
    scroll: ScrollState,
    onSending: (Boolean) -> Unit,
    onSaved: (LocalDate) -> Unit,
) = key(date) {
    val draft by remember { viewModel.draft(date) }.collectAsStateWithLifecycle(null)
    val categories by viewModel.categories.collectAsStateWithLifecycle()
    var isWriting by remember { mutableStateOf(false) }
    var isPublishing by remember { mutableStateOf(false) }
    var savedId by remember { mutableStateOf<String?>(null) }
    val ready = draft
    val showsForm = isLoaded && ready != null &&
        (isWriting || isPublishing || ready.description.isNotEmpty() || dreams.isEmpty())

    Column(Modifier.fillMaxWidth().settling(date), Arrangement.spacedBy(16.dp)) {
        Column {
            Heading(dateLabel(date))
            Dim(remember { "${lunarDate(date)}，${phaseName(phaseOf(date))}" })
        }
        if (!isLoaded) DreamListSkeleton()
        if (dreams.isNotEmpty() && !isPublishing) Column {
            Rule()
            for (dream in dreams) key(dream.id) {
                DreamPreview(dream, (categories as? Loaded.Ready)?.value.orEmpty())
                if (dream.id == savedId && dream.titleCandidates.isNotEmpty()) {
                    Box(Modifier.padding(top = 4.dp, bottom = 16.dp)) { TitleChoices(dream) }
                }
                Rule()
            }
        }
        when {
            showsForm && isPublishing -> PublishStep(
                date = date,
                draft = ready,
                categories = categories,
                viewModel = viewModel,
                scroll = scroll,
                onBack = { isPublishing = false },
                onSending = onSending,
                onSaved = { dream ->
                    isWriting = false
                    isPublishing = false
                    savedId = dream.id
                    onSaved(date)
                },
            )
            showsForm -> DreamForm(date, ready, isWriting, viewModel) { isPublishing = true }
            isLoaded && ready != null ->
                Button("再記一個夢", { isWriting = true }, Modifier.fillMaxWidth(), glyph = Glyph.Plus)
        }
    }
}
