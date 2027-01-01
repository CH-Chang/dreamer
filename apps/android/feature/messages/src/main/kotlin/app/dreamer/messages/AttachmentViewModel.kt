package app.dreamer.messages

import android.content.Context
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Action
import app.dreamer.data.Attachment
import app.dreamer.data.DreamRepository
import app.dreamer.data.MediaFiles
import app.dreamer.data.ServerAddress
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.IOException
import javax.inject.Inject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@HiltViewModel
internal class AttachmentViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val media: MediaFiles,
    private val outbox: Outbox,
    private val dreams: DreamRepository,
    address: ServerAddress,
) : ViewModel() {
    private val dreamPrefix = address.page("dream") + "/"

    fun split(text: String) = splitLinks(text, dreamPrefix)

    fun dream(id: String) = dreams.dream(id)

    fun local(attachment: Attachment) = outbox.localOf(attachment.url)

    suspend fun isGone(attachment: Attachment) = media.isGone(attachment.url)

    fun saving() = Action(viewModelScope)

    fun save(attachment: Attachment, place: Uri, saving: Action) = saving.run {
        val file = media.file(attachment.url)
        withContext(Dispatchers.IO) {
            val output = context.contentResolver.openOutputStream(place) ?: throw IOException("Unwritable place")
            output.use { to -> file.inputStream().use { it.copyTo(to) } }
        }
    }
}
