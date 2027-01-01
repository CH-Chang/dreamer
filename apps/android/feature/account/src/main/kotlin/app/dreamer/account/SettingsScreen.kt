package app.dreamer.account

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Loaded
import app.dreamer.engraving.Picture
import app.dreamer.ui.Columns
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalUser
import app.dreamer.ui.Page
import app.dreamer.ui.PageHead
import app.dreamer.ui.Rows

@Composable
fun SettingsScreen(matching: @Composable () -> Unit = {}) {
    val user = LocalUser.current ?: return
    val navigator = LocalNavigator.current
    val viewModel = hiltViewModel<SettingsViewModel>()
    val securityModel = hiltViewModel<SecurityViewModel>()
    val can = LocalCapabilities.current
    val security = if (can.isServer) securityModel.security.collectAsStateWithLifecycle().value else Loaded.Waiting
    Page(Picture.Key((security as? Loaded.Ready)?.value?.twoStep == true), spacing = 32.dp) {
        PageHead("設定", onBack = navigator::back, back = "回我的")
        Columns(
            left = {
                if (can.isServer) SecuritySection(security, securityModel, viewModel) else Section("帳號安全") {
                    Rows {
                        IdentityRows(viewModel)
                        ScreenshotRow(securityModel)
                    }
                }
            },
            right = {
                PreferenceSection(user, viewModel)
                Section("AI 和語音") {
                    Rows {
                        AiRow(user, viewModel)
                        MicrophoneRow()
                    }
                }
                if (can.social) Section("往來") {
                    Rows {
                        matching()
                        BlockedRow(viewModel)
                    }
                }
                Section("資料") {
                    Rows {
                        StorageRow()
                        ConnectionModeRow()
                        if (can.isServer) ConnectionRow(viewModel)
                        InterfaceRow(viewModel)
                        UpdateRow()
                        DownloadRow(viewModel)
                        if (can.handles) DeletionRow(user, viewModel) else DriveDeletionRow()
                    }
                }
            },
        )
    }
}
