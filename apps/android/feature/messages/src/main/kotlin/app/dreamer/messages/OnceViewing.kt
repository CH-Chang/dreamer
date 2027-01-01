package app.dreamer.messages

import android.graphics.BitmapFactory
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.lifecycle.ViewModel
import app.dreamer.data.OncePhotos
import app.dreamer.data.Talk
import app.dreamer.data.isFinal
import app.dreamer.data.notice
import app.dreamer.data.noticeOf
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

internal sealed interface OnceView {
    data object Closed : OnceView
    data object Sealed : OnceView
    data object Loading : OnceView
    data class Open(val picture: ImageBitmap, val isLeaving: Boolean = false) : OnceView
    data class Failed(val notice: String, val canRetry: Boolean) : OnceView
}

@HiltViewModel
internal class OnceViewModel @Inject constructor(
    private val photos: OncePhotos,
    private val spent: SpentPhotos,
) : ViewModel() {
    suspend fun open(id: String, talk: Talk<*>): ImageBitmap {
        val bytes = photos.open(id, talk)
        return withContext(Dispatchers.Default) { BitmapFactory.decodeByteArray(bytes, 0, bytes.size) }?.asImageBitmap()
            ?: throw noticeOf("這張照片無法顯示", UNREADABLE)
    }

    fun cleanLater() = spent.cleanLater()
}

private const val UNREADABLE = 415

@Stable
internal class OnceViewing(private val scope: CoroutineScope, private val load: suspend () -> ImageBitmap) {
    var view by mutableStateOf<OnceView>(OnceView.Closed)
        private set
    private var loading: Job? = null

    val isShown get() = view != OnceView.Closed

    fun ask() {
        view = OnceView.Sealed
    }

    fun open() {
        view = OnceView.Loading
        loading = scope.launch {
            view = try {
                OnceView.Open(load())
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                OnceView.Failed(error.notice, canRetry = !error.isFinal)
            }
        }
    }

    fun close() {
        val current = view
        if (current is OnceView.Open) view = current.copy(isLeaving = true) else shut()
    }

    fun shut() {
        loading?.cancel()
        view = OnceView.Closed
    }
}
