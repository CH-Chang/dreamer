package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.dreamer.data.Limit
import app.dreamer.data.ModelKind
import app.dreamer.data.SYSTEM_SCOPE
import app.dreamer.ui.Button
import app.dreamer.ui.ChoiceGroup
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.Heading
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Rows
import app.dreamer.ui.Rule
import app.dreamer.ui.Sheet
import app.dreamer.ui.SheetFor
import app.dreamer.ui.Text
import app.dreamer.ui.Type

private const val MAX_TYPED_HANDLE = 21

@Composable
internal fun PersonalLimits(limits: List<Limit>, viewModel: AdminViewModel) = Stack(12.dp) {
    val personal = limits.filter { it.scope != SYSTEM_SCOPE }
    val removing = rememberDoing(viewModel)
    var edited by remember { mutableStateOf<Limit?>(null) }
    var isAdding by remember { mutableStateOf(false) }
    Heading("個人上限")
    Dim("設了以後，會取代那個人的系統預設。")
    if (personal.isEmpty()) Soft("還沒有個人上限", Modifier.padding(vertical = 12.dp))
    else Rows {
        for (limit in personal) key(limit.id) {
            LimitRow(limit, removing.isBusy, { edited = limit }) { removing.run { viewModel.remove(limit.id) } }
        }
    }
    ErrorText(removing.error)
    Button("新增個人上限", { isAdding = true }, Modifier.fillMaxWidth(), Look.Ghost)
    Sheet(isAdding, { isAdding = false }, "新增個人上限") { LimitForm(null, viewModel) { isAdding = false } }
    SheetFor(edited, { edited = null }, { "編輯個人上限" }) { LimitForm(it, viewModel) { edited = null } }
}

@Composable
private fun LimitRow(limit: Limit, isBusy: Boolean, onEdit: () -> Unit, onRemove: () -> Unit) =
    Stack(4.dp, Modifier.padding(top = 16.dp)) {
        var isConfirming by remember { mutableStateOf(false) }
        val name = if (limit.scope.isEmpty()) "已離開的使用者" else "@${limit.scope}"
        val subject = "$name 的${limit.type.label}上限"
        val removal = if (isConfirming) "確定移除" else "移除"
        Text(name, style = Type.strong)
        Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
            Cell("種類", limit.type.label, Modifier.weight(1f))
            Cell("每日", "${limit.daily}", Modifier.weight(1f))
            Cell("每月", "${limit.monthly}", Modifier.weight(1f))
        }
        Row(Modifier.offset(x = (-10).dp), Arrangement.spacedBy(6.dp)) {
            if (limit.scope.isNotEmpty()) Button(
                label = "編輯",
                onClick = onEdit,
                modifier = Modifier.semantics { contentDescription = "編輯 $subject" },
                look = Look.Quiet,
                isSmall = true,
            )
            Button(
                label = removal,
                onClick = { if (isConfirming) onRemove() else isConfirming = true },
                modifier = Modifier.semantics { contentDescription = "$removal $subject" },
                look = if (isConfirming) Look.Danger else Look.Quiet,
                isEnabled = !isBusy,
                isSmall = true,
            )
        }
        Rule(Modifier.padding(top = 8.dp))
    }

@Composable
private fun LimitForm(limit: Limit?, viewModel: AdminViewModel, onSaved: () -> Unit) = Stack(20.dp) {
    val handle = rememberTextFieldState(limit?.scope.orEmpty())
    var kind by rememberSaveable { mutableStateOf(limit?.type ?: ModelKind.Comic) }
    val state = rememberAmounts(limit?.let { Amounts(it.daily, it.monthly) })
    val doing = rememberDoing(viewModel)
    val amounts = state.amounts
    if (limit != null) Text("@${limit.scope} · ${limit.type.label}", color = LocalPalette.current.accent)
    else {
        Field(
            handle, label = "使用者的公開 ID", placeholder = "@", max = MAX_TYPED_HANDLE, showsCount = false, keyboard = plainKeyboard,
        )
        ChoiceGroup("種類", kind, kindChoices) { kind = it }
    }
    AmountFields(state, "")
    Dim("0 代表不能生成")
    ErrorText(doing.error)
    DoingButton("儲存", doing, Modifier.fillMaxWidth(), isEnabled = handle.text.isNotBlank() && amounts != null) {
        if (amounts != null) doing.run {
            viewModel.savePersonal(kind, handle.text.toString(), amounts)
            onSaved()
        }
    }
}
