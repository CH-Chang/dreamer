package app.dreamer.diary

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Category
import app.dreamer.ui.Button
import app.dreamer.ui.CategoryIcon
import app.dreamer.ui.Dim
import app.dreamer.ui.LoadedContent
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.MessageBox
import app.dreamer.ui.Page
import app.dreamer.ui.PageHead
import app.dreamer.ui.Place
import app.dreamer.ui.Rule
import app.dreamer.ui.Text
import app.dreamer.ui.hued

@Composable
fun CategoriesScreen() {
    val viewModel = hiltViewModel<CategoriesViewModel>()
    val navigator = LocalNavigator.current
    val loaded by viewModel.categories.collectAsStateWithLifecycle()
    val counts by viewModel.counts.collectAsStateWithLifecycle()
    val creation by viewModel.creation.state.collectAsStateWithLifecycle()
    val change by viewModel.change.state.collectAsStateWithLifecycle()
    val deletion by viewModel.deletion.state.collectAsStateWithLifecycle()
    var editingId by rememberSaveable { mutableStateOf<String?>(null) }
    var deleting by remember { mutableStateOf<Category?>(null) }
    Page(spacing = 28.dp) {
        PageHead("類別", onBack = { navigator.go(Place.Me) }, back = "回我的")
        CategoryForm("類別名稱", "新增", null, creation, viewModel::create)
        LoadedContent(loaded, viewModel::retry) { categories ->
            if (categories.isEmpty()) Text("還沒有類別", color = LocalPalette.current.dim)
            else Column {
                Rule()
                for (category in categories) key(category.id) {
                    if (editingId == category.id) Box(Modifier.padding(vertical = 20.dp)) {
                        CategoryForm(
                            label = "新的名稱",
                            submit = "儲存",
                            category = category,
                            progress = change,
                            onSubmit = { viewModel.update(category.id, it) { editingId = null } },
                            onCancel = { editingId = null },
                        )
                    }
                    else CategoryRow(
                        category = category,
                        count = counts?.let { it[category.id] ?: 0 },
                        onEdit = { editingId = category.id },
                        onDelete = { deleting = category },
                    )
                    Rule()
                }
            }
        }
    }
    MessageBox(
        isOpen = deleting != null,
        title = "刪除類別",
        message = "這個類別也會從你的夢境上移除。",
        onConfirm = { deleting?.let { viewModel.delete(it.id) { deleting = null } } },
        onCancel = { deleting = null },
        confirm = "刪除",
        isBusy = deletion.isBusy,
        error = deletion.notice,
    )
}

@Composable
private fun CategoryRow(category: Category, count: Int?, onEdit: () -> Unit, onDelete: () -> Unit) = Row(
    modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(vertical = 4.dp),
    horizontalArrangement = Arrangement.spacedBy(12.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    Box(Modifier.size(32.dp), Alignment.Center) {
        CategoryIcon(category.icon, category.name, color = hued(category.color))
    }
    Column(Modifier.weight(1f)) {
        Text(category.name)
        if (count != null) Dim("$count 個夢")
    }
    Row {
        Button("編輯", onEdit, look = Look.Quiet, isSmall = true)
        Button("刪除", onDelete, look = Look.Quiet, isSmall = true)
    }
}
