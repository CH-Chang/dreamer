package app.dreamer.account

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Security
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.LoadError
import app.dreamer.ui.Look
import app.dreamer.ui.Sheet
import app.dreamer.ui.Spinner

@Composable
internal fun ConfirmSheet(security: Security?, notice: String?, viewModel: SecurityViewModel) {
    val question by viewModel.question.collectAsStateWithLifecycle()
    val activity = LocalContext.current
    Sheet(question != null, viewModel::refuse, "確認是你") {
        Stack(20.dp) {
            Dim("接下來 10 分鐘更改帳號安全時，不會再問一次。")
            when {
                security == null -> if (notice != null) LoadError(notice, viewModel::reload) else Spinner()
                security.twoStep -> SecondStepForm(
                    owner = viewModel,
                    methods = security.methods,
                    canUsePasskeys = viewModel.canUsePasskeys,
                    onPasskey = { viewModel.confirmWithPasskey(activity) },
                    onCode = { method, code -> viewModel.confirm(method, code) },
                )
                else -> SignInAgain(security, viewModel)
            }
        }
    }
}

@Composable
private fun SignInAgain(security: Security, viewModel: SecurityViewModel) = Stack(12.dp) {
    val activity = LocalContext.current
    val google = rememberDoing(viewModel)
    val passkey = rememberDoing(viewModel)
    DoingButton("使用 Google 登入", google, Modifier.fillMaxWidth()) { google.run { viewModel.confirmWithGoogle(activity) } }
    ErrorText(google.error)
    if (security.passkeys.isNotEmpty() && viewModel.canUsePasskeys) {
        DoingButton("使用通行密鑰", passkey, Modifier.fillMaxWidth(), Look.Quiet, Glyph.Key) {
            passkey.run { viewModel.confirmWithPasskey(activity) }
        }
        ErrorText(passkey.error)
    }
}
