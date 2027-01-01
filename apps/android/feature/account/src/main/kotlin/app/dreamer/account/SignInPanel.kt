package app.dreamer.account

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.Look
import app.dreamer.ui.SheetFor

@Composable
internal fun SignInPanel() = Stack(8.dp) {
    if (LocalCapabilities.current.isServer) ServerSignIn() else DriveSignIn()
    ChangeConnection()
}

@Composable
private fun ServerSignIn() = Stack(8.dp) {
    val viewModel = hiltViewModel<SignInViewModel>()
    val state by viewModel.state.collectAsStateWithLifecycle()
    val activity = LocalContext.current
    val google = rememberDoing(viewModel)
    val passkey = rememberDoing(viewModel)
    val consent = rememberDoing(viewModel)
    val decline = {
        if (!consent.isBusy) {
            consent.clearError()
            viewModel.decline()
        }
    }
    DoingButton("使用 Google 登入", google, Modifier.fillMaxWidth()) { google.run { viewModel.signIn(activity) } }
    ErrorText(google.error ?: state.notice)
    if (viewModel.canUsePasskeys) {
        DoingButton("使用通行密鑰登入", passkey, Modifier.fillMaxWidth(), Look.Quiet, Glyph.Key) {
            passkey.run { viewModel.signInWithPasskey(activity) }
        }
        ErrorText(passkey.error)
    }
    SheetFor(state.newcomer, decline, { "個人資料保護聲明與隱私權條款" }) { RegistrationForm(viewModel, it, consent, decline) }
    SheetFor(state.returning, decline, { "使用前請確認" }) { ConsentForm(consent, decline) { viewModel.accept(it) } }
    SheetFor(state.secondStep, decline, { "再確認一次是你" }) { step ->
        SecondStepForm(
            owner = viewModel,
            methods = step.methods,
            canUsePasskeys = viewModel.canUsePasskeys,
            onPasskey = { viewModel.answerWithPasskey(activity, step) },
            onCode = { method, code -> viewModel.answer(step, method, code) },
        )
    }
}
