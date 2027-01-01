package app.dreamer.data

import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope

@Singleton
class Talks @Inject internal constructor(
    private val messages: MessageRepository,
    private val matches: MatchRepository,
    private val signals: Signals,
    account: AccountRepository,
    scope: CoroutineScope,
) {
    private val people = ConcurrentHashMap<String, Talk<Conversation>>()
    private val strangers = ConcurrentHashMap<String, Talk<MatchChat>>()

    init {
        account.onChange(scope) {
            (people.values + strangers.values).forEach { it.clear() }
            people.clear()
            strangers.clear()
        }
    }

    fun person(handle: String) = people.getOrPut(handle) {
        Talk(handle, messages.channel(handle), messages.changes, signals.isLive)
    }

    fun stranger(code: String) = strangers.getOrPut(code) {
        Talk(matchKey(code), matches.channel(code), matches.changes, signals.isLive)
    }

    fun meet(chat: MatchChat) = stranger(chat.code).show(chat)

    fun forget(handle: String) {
        people.remove(handle)?.clear()
        messages.boxes.values.forEach { box -> box.change { it.without(handle) } }
    }

    fun forgetMatch(code: String) {
        strangers.remove(code)?.clear()
        matches.chats.change { it.without(code) }
    }
}
