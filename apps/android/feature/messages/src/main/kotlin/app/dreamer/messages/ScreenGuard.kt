package app.dreamer.messages

import android.view.WindowManager.LayoutParams.FLAG_SECURE
import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import app.dreamer.data.PreferenceStore
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update

private val covers = MutableStateFlow(0)

@HiltViewModel
internal class ScreenGuardViewModel @Inject constructor(store: PreferenceStore) : ViewModel() {
    val isCovered = combine(store.preferences, covers) { preferences, count -> preferences.blocksScreenshots || count > 0 }
        .stateIn(viewModelScope, SharingStarted.Eagerly, true)
}

@Composable
fun ScreenGuard() {
    val window = LocalActivity.current?.window ?: return
    val isCovered by hiltViewModel<ScreenGuardViewModel>().isCovered.collectAsStateWithLifecycle()
    SideEffect { window.setFlags(if (isCovered) FLAG_SECURE else 0, FLAG_SECURE) }
}

@Composable
internal fun ScreenCover() = DisposableEffect(Unit) {
    covers.update { it + 1 }
    onDispose { covers.update { it - 1 } }
}
