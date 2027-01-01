package app.dreamer.messages

import app.dreamer.data.Action
import app.dreamer.data.GoogleAccess
import app.dreamer.data.Meeting
import app.dreamer.data.Talk
import javax.inject.Inject
import kotlinx.coroutines.CoroutineScope

internal class TalkModel<T : Meeting>(
    val talk: Talk<T>,
    val composer: Composer,
    val outbox: Outbox,
    private val google: GoogleAccess,
    scope: CoroutineScope,
) {
    val retrying = Action(scope)
    val changing = Action(scope)
    val leaving = Action(scope)

    fun retry(outgoing: Outgoing) = retrying.run {
        if (outgoing.file != null) google.authorize(GoogleAccess.DRIVE)
        outbox.retry(outgoing.clientId)
    }
}

internal class TalkModels @Inject constructor(
    private val composers: Composers,
    private val outbox: Outbox,
    private val google: GoogleAccess,
) {
    fun <T : Meeting> create(talk: Talk<T>, scope: CoroutineScope, refusal: String) =
        TalkModel(talk, composers.create(talk, scope, refusal), outbox, google, scope)
}
