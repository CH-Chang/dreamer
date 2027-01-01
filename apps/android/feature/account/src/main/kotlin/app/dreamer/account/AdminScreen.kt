package app.dreamer.account

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.paging.LoadState
import androidx.paging.compose.collectAsLazyPagingItems
import androidx.paging.compose.itemKey
import app.dreamer.data.Role
import app.dreamer.data.notice
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Heading
import app.dreamer.ui.LazyPage
import app.dreamer.ui.LoadError
import app.dreamer.ui.LoadedContent
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalUser
import app.dreamer.ui.PageEnd
import app.dreamer.ui.PageHead
import app.dreamer.ui.Place
import app.dreamer.ui.Side
import app.dreamer.ui.Spinner

@Composable
fun AdminScreen() {
    val navigator = LocalNavigator.current
    val role = LocalUser.current?.role
    LaunchedEffect(role) { if (role == Role.User) navigator.go(Place.Calendar) }
    if (role != Role.Admin) return
    val viewModel = hiltViewModel<AdminViewModel>()
    val reports = viewModel.reports.collectAsLazyPagingItems()
    val limits by viewModel.limits.collectAsStateWithLifecycle()
    val site by viewModel.site.collectAsStateWithLifecycle()
    val resolving = rememberDoing(viewModel)
    val side = Modifier.padding(horizontal = Side)
    val section = side.padding(top = 48.dp)
    LazyPage {
        item("head") { PageHead("管理", side, "只有管理員看得到", navigator::back, "回我的") }
        item("reports") {
            Stack(12.dp, section) {
                Heading("檢舉")
                Dim("只會附上被檢舉的那一則訊息或留言。匿名聊天的雙方不知道彼此是誰，處理時請不要透露。")
                ErrorText(resolving.error)
                val refresh = reports.loadState.refresh
                when {
                    reports.itemCount > 0 -> Unit
                    refresh is LoadState.Error -> LoadError(refresh.error.notice, reports::retry)
                    refresh is LoadState.Loading -> Spinner()
                    else -> Soft("沒有待處理的檢舉", Modifier.padding(vertical = 12.dp))
                }
            }
        }
        items(reports.itemCount, reports.itemKey { it.id }) { index ->
            reports[index]?.let { report ->
                Box(side.animateItem()) { ReportRow(report) { resolving.run { viewModel.resolve(report) } } }
            }
        }
        item("more") { PageEnd(reports) }
        item("site") {
            Column(section) { LoadedContent(site, viewModel::reload) { SiteLimits(it, viewModel) } }
        }
        item("limits") {
            Column(section) {
                LoadedContent(limits, viewModel::reload) {
                    Stack(48.dp) {
                        DefaultLimits(it, viewModel)
                        PersonalLimits(it, viewModel)
                    }
                }
            }
        }
        item("models") { Column(section) { ModelSettings(viewModel) } }
    }
}
