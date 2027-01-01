package app.dreamer.dream

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import app.dreamer.data.Category
import app.dreamer.data.Dream
import app.dreamer.engraving.Cover
import app.dreamer.social.TitleChoices
import app.dreamer.ui.Avatar
import app.dreamer.ui.Dim
import app.dreamer.ui.Heading
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Place
import app.dreamer.ui.RowFrame
import app.dreamer.ui.Rows
import app.dreamer.ui.TagChips
import app.dreamer.ui.Text
import app.dreamer.ui.Tide
import app.dreamer.ui.Type
import app.dreamer.ui.ink
import app.dreamer.ui.summaryOf
import java.time.LocalDate

@Composable
internal fun Modifier.settling(key: Any, distance: Float = 12f, millis: Int = 700): Modifier {
    val age = remember(key) { Animatable(0f) }
    LaunchedEffect(key) { age.animateTo(1f, tween(millis, easing = Tide)) }
    return graphicsLayer {
        alpha = age.value
        translationY = (1 - age.value) * distance.dp.toPx()
    }
}

private fun dayText(date: String) = with(LocalDate.parse(date)) { "$year 年 $monthValue 月 $dayOfMonth 日" }

@Composable
internal fun DreamHead(dream: Dream) = Column(Modifier.settling(dream.id), Arrangement.spacedBy(8.dp)) {
    val navigator = LocalNavigator.current
    Heading(dream.title.ifEmpty { "無標題" }, style = Type.title)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(24.dp), itemVerticalAlignment = Alignment.CenterVertically) {
        Dim("${dayText(dream.date)} · ${summaryOf(dream.kind, dream.visibility)}")
        val author = dream.author.takeUnless { dream.isMine } ?: return@FlowRow
        Row(
            modifier = Modifier.ink { navigator.go(Place.Person(author.handle)) }.heightIn(min = 44.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Avatar(author.avatarUrl, author.handle)
            Text(author.name, style = Type.small, color = LocalPalette.current.accent)
        }
    }
}

@Composable
internal fun DreamTale(dream: Dream, categories: List<Category>) = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    val accent = LocalPalette.current.accent
    val words = remember(dream.description, accent) {
        val first = dream.description.offsetByCodePoints(0, minOf(1, dream.description.length))
        buildAnnotatedString {
            withStyle(SpanStyle(accent)) { append(dream.description.take(first)) }
            append(dream.description.drop(first))
        }
    }
    SelectionContainer { Text(words, style = Type.tale) }
    TagChips(dream.tags, categories)
    if (dream.isMine) TitleChoices(dream)
}

@Composable
internal fun SameDay(dreams: List<Dream>) = Section("同一天的夢") {
    val navigator = LocalNavigator.current
    Rows {
        for (dream in dreams) RowFrame({ navigator.go(Place.Dream(dream.id)) }) {
            Cover(dream.engraving, dream.id, Modifier.size(64.dp, 84.dp))
            Column(Modifier.padding(vertical = 8.dp)) {
                Dim(summaryOf(dream.kind, dream.visibility))
                Text(dream.title.ifEmpty { "無標題" }, style = Type.head)
                Text(dream.description, color = LocalPalette.current.dim, maxLines = 1)
            }
        }
    }
}
