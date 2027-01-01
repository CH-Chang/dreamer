package app.dreamer.account

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Loaded
import app.dreamer.data.Security
import app.dreamer.data.TotpSetup
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.LoadError
import app.dreamer.ui.Row
import app.dreamer.ui.Rule
import app.dreamer.ui.SheetFor
import app.dreamer.ui.Skeleton

private const val FEW_CODES = 3
private const val MAX_PASSKEYS = 10
internal const val LAST_METHOD = "這是最後一種驗證方式。移除後，兩步驟驗證會一起關閉，備用碼也會失效。"

private enum class Change(val title: String, val text: String, val action: String) {
    Off("關閉兩步驟驗證", "之後只要有你的 Google 帳號就能登入，備用碼也會失效。", "確定關閉"),
    Totp("移除驗證器 App", "之後不能再用驗證器 App 的數字登入。", "移除"),
    Codes("重新產生備用碼", "舊的備用碼會立刻失效，請換成新的。", "重新產生"),
}

@Composable
internal fun SecuritySection(security: Loaded<Security>, viewModel: SecurityViewModel, settings: SettingsViewModel) =
    Section("帳號安全") {
        when (security) {
            Loaded.Waiting -> Skeleton(Modifier.fillMaxWidth().height(256.dp))
            is Loaded.Failed -> LoadError(security.notice, viewModel::reload)
            is Loaded.Ready -> Methods(security.value, viewModel)
        }
        Stack(0.dp) {
            if (security !is Loaded.Ready) Rule()
            DevicesRow(settings)
            IdentityRows(settings)
            ScreenshotRow(viewModel)
        }
        ConfirmSheet((security as? Loaded.Ready)?.value, (security as? Loaded.Failed)?.notice, viewModel)
        CodesSheet(viewModel)
    }

@Composable
private fun Methods(security: Security, viewModel: SecurityViewModel) {
    val codes by viewModel.codes.collectAsStateWithLifecycle()
    var setup by remember { mutableStateOf<TotpSetup?>(null) }
    var asked by remember { mutableStateOf<Change?>(null) }
    val settingUp = rememberDoing(viewModel)
    val switching = rememberDoing(viewModel)
    val isMissingCodes = codes.isUnseen && security.twoStep
    val beginSetup = { settingUp.run { setup = viewModel.beginTotp() } }
    LaunchedEffect(isMissingCodes) {
        if (isMissingCodes) {
            setup = null
            asked = null
        }
    }

    Soft(
        if (security.twoStep) "用 Google 登入後，還要再確認一次是你。"
        else "開啟兩步驟驗證，別人就算拿到你的 Google 帳號，也讀不到你的夢。開啟時，其他裝置會登出。",
    )
    if (!security.twoStep) DoingButton("開啟兩步驟驗證", if (security.hasMethod) switching else settingUp) {
        if (security.hasMethod) switching.run { viewModel.switchTwoStep(true) } else beginSetup()
    }
    ErrorText(switching.error ?: settingUp.error)
    Stack(0.dp) {
        Rule()
        if (security.twoStep) Row("兩步驟驗證", glyph = Glyph.Shield, value = "已開啟") { asked = Change.Off }
        Row(
            label = "驗證器 App",
            glyph = Glyph.Phone,
            value = if (security.totp) "已設定" else "未設定",
            isBusy = settingUp.isBusy,
            onClick = { if (security.totp) asked = Change.Totp else beginSetup() },
        )
        PasskeyRow(security, viewModel)
        if (security.twoStep) Row(
            label = "備用碼",
            glyph = Glyph.Codes,
            hint = "快用完了，請重新產生並存好".takeIf { security.recoveryCodesLeft <= FEW_CODES },
            value = "剩 ${security.recoveryCodesLeft} 組",
            onClick = { asked = Change.Codes },
        )
    }

    SheetFor(asked, { asked = null }, Change::title) { change ->
        val text = if (change == Change.Totp && security.isLastMethod) LAST_METHOD else change.text
        Confirm(viewModel, text, change.action, { asked = null }) {
            when (change) {
                Change.Off -> viewModel.switchTwoStep(false)
                Change.Totp -> viewModel.removeTotp()
                Change.Codes -> viewModel.renewCodes()
            }
        }
    }
    SheetFor(setup, { setup = null }, { "設定驗證器 App" }) { TotpForm(it, viewModel) { setup = null } }
    MissingCodesSheet(isMissingCodes, viewModel)
}

@Composable
private fun PasskeyRow(security: Security, viewModel: SecurityViewModel) {
    val passkeys = security.passkeys
    SheetRow("通行密鑰", Glyph.Key, if (passkeys.isEmpty()) "未設定" else "${passkeys.size} 個") {
        val activity = LocalContext.current
        val adding = rememberDoing(viewModel)
        Soft("用指紋、臉或螢幕鎖登入，不必再經過 Google。")
        if (passkeys.isNotEmpty()) PasskeyList(passkeys, security.isLastMethod, viewModel)
        if (!viewModel.canUsePasskeys) Soft("這台裝置不能新增通行密鑰。")
        ErrorText(adding.error)
        if (viewModel.canUsePasskeys && passkeys.size < MAX_PASSKEYS) {
            DoingButton("新增通行密鑰", adding) { adding.run { viewModel.addPasskey(activity) } }
        }
    }
}
