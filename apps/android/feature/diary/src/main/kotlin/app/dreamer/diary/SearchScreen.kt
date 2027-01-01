package app.dreamer.diary

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Dream
import app.dreamer.data.Loaded
import app.dreamer.engraving.Blank
import app.dreamer.ui.Dim
import app.dreamer.ui.DreamListSkeleton
import app.dreamer.ui.DreamPreview
import app.dreamer.ui.Field
import app.dreamer.ui.Glyph
import app.dreamer.ui.Icon
import app.dreamer.ui.LazyPage
import app.dreamer.ui.LoadError
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.PageHead
import app.dreamer.ui.Place
import app.dreamer.ui.Rule
import app.dreamer.ui.Side
import app.dreamer.ui.Text
import app.dreamer.ui.Type

@Composable
internal fun SearchBox(query: String = "") {
    val navigator = LocalNavigator.current
    val state = rememberTextFieldState(query)
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(Glyph.Search, color = LocalPalette.current.dim)
        Field(
            state = state,
            modifier = Modifier.weight(1f),
            name = "搜尋",
            placeholder = "搜尋夢境",
            keyboard = KeyboardOptions(imeAction = ImeAction.Search),
            onSubmit = {
                val wanted = state.text.trim()
                if (wanted.isNotEmpty()) navigator.go(Place.Search("$wanted"))
            },
        )
    }
}

@Composable
fun SearchScreen(query: String) {
    val viewModel = hiltViewModel<SearchViewModel>()
    val navigator = LocalNavigator.current
    val loaded by viewModel.diary.collectAsStateWithLifecycle()
    val parsed = remember(query) { queryOf(query) }
    val diary = (loaded as? Loaded.Ready)?.value
    val results = remember(diary, parsed) { diary?.dreams?.matching(parsed, diary.categories) }
    LazyPage {
        item("head") {
            Column(Modifier.padding(horizontal = Side).padding(bottom = 32.dp), Arrangement.spacedBy(28.dp)) {
                PageHead(if (query.isEmpty()) "搜尋" else "搜尋結果", onBack = { navigator.go(Place.Me) }, back = "回我的")
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SearchBox(query)
                    Dim("也可以輸入 #類別、since:2026-01 或 to:2026-12-31")
                }
            }
        }
        if (query.isEmpty()) item("blank") { Box(Modifier.fillMaxWidth(), Alignment.Center) { Blank() } }
        else {
            item("note") { Notes(parsed, results, loaded, viewModel::retry) }
            items(results.orEmpty(), Dream::id) { dream ->
                Column(Modifier.padding(horizontal = Side).animateItem()) {
                    DreamPreview(dream, diary?.categories.orEmpty(), showsDate = true)
                    Rule()
                }
            }
        }
    }
}

@Composable
private fun Notes(query: Query, results: List<Dream>?, loaded: Loaded<Diary>, onRetry: () -> Unit) =
    Column(Modifier.padding(horizontal = Side), Arrangement.spacedBy(16.dp)) {
        if (query.unread.isNotEmpty()) Text(
            "看不懂這些日期，已略過：${query.unread.joinToString("、")}", style = Type.small, color = LocalPalette.current.warn,
        )
        when {
            results != null -> {
                Dim(if (results.isEmpty()) "找不到符合的夢境" else "共 ${results.size} 則")
                if (results.isNotEmpty()) Rule()
            }
            loaded is Loaded.Failed -> LoadError(loaded.notice, onRetry)
            else -> DreamListSkeleton()
        }
    }
