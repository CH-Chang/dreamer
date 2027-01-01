package app.dreamer.account

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.ModelChoice
import app.dreamer.data.ModelChoices
import app.dreamer.data.ModelKind
import app.dreamer.data.findModel
import app.dreamer.data.fitChoice
import app.dreamer.data.modelsFor
import app.dreamer.ui.Choice
import app.dreamer.ui.ChoiceGroup
import app.dreamer.ui.Dim
import app.dreamer.ui.Heading
import app.dreamer.ui.LoadedContent
import app.dreamer.ui.Rule
import app.dreamer.ui.Select
import app.dreamer.ui.Text
import app.dreamer.ui.Type

private val optionLabels =
    mapOf("size" to "圖片大小", "ratio" to "比例", "seconds" to "長度", "resolution" to "解析度", "sound" to "聲音")
private val valueLabels = mapOf("auto" to "自動", "on" to "有", "off" to "無")

internal fun valueLabel(option: String, value: String) = if (option == "seconds") "$value 秒" else valueLabels[value] ?: value

@Composable
internal fun ModelSettings(viewModel: AdminViewModel, withKey: Boolean = false) = Stack {
    val models by viewModel.models.collectAsStateWithLifecycle()
    Stack(12.dp) {
        Heading("AI 模型")
        Dim("變更只影響之後的生成，費用依模型與選項而不同。")
    }
    LoadedContent(models, viewModel::reloadModels) { ModelForm(it, withKey, viewModel) }
}

@Composable
private fun ModelForm(stored: ModelChoices, withKey: Boolean, viewModel: AdminViewModel) = Stack {
    val former = remember(stored, withKey) { ModelKind.entries.associateWith { fitChoice(it, stored[it], withKey) } }
    val edited = remember(stored, withKey) { mutableStateMapOf<ModelKind, ModelChoice>() }
    val changes = edited.filter { (kind, choice) -> choice != former[kind] }
    for (kind in ModelKind.entries) ModelFields(kind, edited[kind] ?: former.getValue(kind), withKey) { edited[kind] = it }
    SaveRow("儲存模型", viewModel, changes.isNotEmpty()) { viewModel.saveModels(changes) }
}

@Composable
private fun ModelFields(kind: ModelKind, choice: ModelChoice, withKey: Boolean, onChange: (ModelChoice) -> Unit) = Stack(16.dp) {
    val model = findModel(kind, choice.model)
    val models = remember(kind, withKey) { modelsFor(kind, withKey).map { Choice(it.id, it.name, it.description) } }
    Rule()
    Text(kind.label, style = Type.strong)
    Stack(6.dp) {
        Select(null, choice.model, models, name = "${kind.label}模型") { onChange(fitChoice(kind, choice.copy(model = it), withKey)) }
        Dim(model.description)
    }
    for ((option, values) in model.options) if (values.size > 1) ChoiceGroup(
        label = optionLabels[option],
        value = choice.options.getValue(option),
        choices = values.map { Choice(it, valueLabel(option, it)) },
    ) { onChange(choice.copy(options = choice.options + (option to it))) }
}
