package app.dreamer.messages

import android.content.Context
import android.net.Uri
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.dreamer.data.AccountRepository
import app.dreamer.data.Action
import app.dreamer.data.AttachmentKind
import app.dreamer.data.GoogleAccess
import app.dreamer.data.Loaded
import app.dreamer.data.MessageRepository
import app.dreamer.data.Talk
import app.dreamer.data.attempt
import app.dreamer.data.onChange
import dagger.hilt.android.qualifiers.ApplicationContext
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

@Stable
internal class Draft {
    val text = TextFieldState()
    var file by mutableStateOf<PreparedFile?>(null)
}

@Stable
internal class Composer(
    private val talk: Talk<*>,
    private val draft: Draft,
    private val outbox: Outbox,
    private val files: FilePreparation,
    private val messages: MessageRepository,
    private val google: GoogleAccess,
    val recorder: Recorder,
    private val refusal: String,
    private val scope: CoroutineScope,
) {
    val text = draft.text
    val preparing = Action(scope)
    val sending = Action(scope)
    val file get() = draft.file
    val hasContent by derivedStateOf { text.text.isNotBlank() || file != null }
    private var takesOnce by mutableStateOf(false)
    val offersOnce get() = file?.let { it.kind == AttachmentKind.Image && (takesOnce || it.isOnce) } == true
    var canAttach by mutableStateOf(false)
    var note by mutableStateOf<String?>(null)
        private set

    fun add(chosen: List<Uri>) {
        note = null
        if (!canAttach) note = refusal else preparing.run {
            attach(files.prepare(chosen.first()))
            if (chosen.size > 1) note = "一則訊息只能放一個檔案，已加入第一個"
        }
    }

    fun attach(next: PreparedFile?) {
        draft.file?.file?.delete()
        draft.file = next
        if (next?.kind == AttachmentKind.Image && !takesOnce) scope.launch {
            takesOnce = (attempt { messages.takesOnce() } as? Loaded.Ready)?.value == true
        }
    }

    fun setOnce(isOnce: Boolean) {
        draft.file = draft.file?.copy(isOnce = isOnce)
    }

    fun write(topic: String) = text.setTextAndPlaceCursorAtEnd(topic)

    fun submit() {
        if (!hasContent || preparing.state.value.isBusy) return
        sending.run {
            val file = draft.file
            if (file != null) google.authorize(GoogleAccess.DRIVE)
            outbox.send(talk, text.text.trim().toString(), file)
            note = null
            draft.file = null
            text.clearText()
        }
    }
}

@Singleton
internal class Composers @Inject constructor(
    @ApplicationContext private val context: Context,
    private val outbox: Outbox,
    private val files: FilePreparation,
    private val messages: MessageRepository,
    private val google: GoogleAccess,
    account: AccountRepository,
    scope: CoroutineScope,
) {
    private val drafts = ConcurrentHashMap<String, Draft>()

    init {
        account.onChange(scope) {
            drafts.values.forEach { it.file?.file?.delete() }
            drafts.clear()
        }
    }

    fun create(talk: Talk<*>, scope: CoroutineScope, refusal: String): Composer {
        val draft = drafts.getOrPut(talk.key, ::Draft)
        lateinit var composer: Composer
        val recorder = Recorder(context, files, scope) { composer.attach(it) }
        composer = Composer(talk, draft, outbox, files, messages, google, recorder, refusal, scope)
        return composer
    }
}
