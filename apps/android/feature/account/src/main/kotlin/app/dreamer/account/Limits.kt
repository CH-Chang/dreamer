package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.dreamer.data.Limit
import app.dreamer.data.ModelKind
import app.dreamer.data.SiteUsage
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Heading
import app.dreamer.ui.Look
import app.dreamer.ui.Rows
import app.dreamer.ui.Rule
import app.dreamer.ui.Text
import app.dreamer.ui.Type

@Composable
internal fun SiteLimits(usages: List<SiteUsage>, viewModel: AdminViewModel) = LimitForm(
    title = "全站上限",
    note = "所有人合計使用系統額度的次數，台北時間每日午夜與每月 1 號重新計算，0 代表停用。",
    action = "儲存全站上限",
    former = usages.associate { it.type to Amounts(it.dailyLimit, it.monthlyLimit) },
    viewModel = viewModel,
    nameOf = { "${it.label}全站" },
    onSave = viewModel::saveSite,
) { kind ->
    val usage = usages.first { it.type == kind }
    Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
        Cell("今天已用", "${usage.daily}", Modifier.weight(1f))
        Cell("本月已用", "${usage.monthly}", Modifier.weight(1f))
    }
}

@Composable
internal fun DefaultLimits(limits: List<Limit>, viewModel: AdminViewModel) {
    val defaults = remember(limits) { defaultsOf(limits).associateBy { it.type } }
    LimitForm(
        title = "系統預設",
        note = "沒有個人上限的人都照這裡計算，0 代表不能生成。",
        action = "儲存預設",
        former = defaults.mapValues { Amounts(it.value.daily, it.value.monthly) },
        viewModel = viewModel,
        nameOf = { it.label },
        onSave = { changes ->
            viewModel.saveDefaults(
                changes.map { (kind, amounts) ->
                    defaults.getValue(kind).copy(daily = amounts.daily, monthly = amounts.monthly)
                },
            )
        },
    )
}

@Composable
private fun LimitForm(
    title: String,
    note: String,
    action: String,
    former: Map<ModelKind, Amounts>,
    viewModel: AdminViewModel,
    nameOf: (ModelKind) -> String,
    onSave: suspend (Map<ModelKind, Amounts>) -> Unit,
    used: @Composable (ModelKind) -> Unit = {},
) = Stack(12.dp) {
    val fields = former.mapValues { (kind, amounts) -> key(kind) { rememberAmounts(amounts) } }
    val isFilled = fields.values.all { it.amounts != null }
    val changes = fields.filterValues { it.isChanged }
    Heading(title)
    Dim(note)
    Rows {
        for ((kind, state) in fields) Stack(8.dp, Modifier.padding(top = 16.dp)) {
            Text(kind.label, style = Type.strong)
            used(kind)
            AmountFields(state, nameOf(kind))
            Rule(Modifier.padding(top = 8.dp))
        }
    }
    SaveRow(action, viewModel, isFilled && changes.isNotEmpty()) {
        onSave(changes.mapValues { it.value.amounts!! })
    }
}

@Composable
internal fun SaveRow(action: String, viewModel: AdminViewModel, canSave: Boolean, onSave: suspend () -> Unit) {
    val doing = rememberDoing(viewModel)
    var isSaved by remember { mutableStateOf(false) }
    ErrorText(doing.error)
    DoingButton(action, doing, Modifier.fillMaxWidth(), Look.Ghost, isEnabled = canSave) {
        isSaved = false
        doing.run {
            onSave()
            isSaved = true
        }
    }
    Dim(if (isSaved && !canSave) "已儲存" else "", Modifier.semantics { liveRegion = LiveRegionMode.Polite })
}

@Composable
internal fun Cell(label: String, value: String, modifier: Modifier = Modifier) = Stack(0.dp, modifier) {
    Dim(label)
    Text(value)
}
