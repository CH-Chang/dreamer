package app.dreamer.messages

import app.dreamer.data.Message
import app.dreamer.ui.dayOf
import java.time.LocalDate

internal sealed interface Entry {
    val key: String

    data class Said(val message: Message) : Entry {
        override val key get() = message.clientId.ifEmpty { message.id }
    }

    data class Leaving(val outgoing: Outgoing) : Entry {
        override val key get() = outgoing.clientId
    }

    data class Day(val date: LocalDate) : Entry {
        override val key get() = "day:$date"
    }
}

internal fun entriesOf(messages: List<Message>, outbox: List<Outgoing>, key: String): List<Entry> = buildList {
    val arrived = messages.mapTo(HashSet(), Message::clientId)
    outbox.asReversed().forEach { if (it.talk.key == key && it.clientId !in arrived) add(Entry.Leaving(it)) }
    messages.forEachIndexed { index, message ->
        add(Entry.Said(message))
        val day = dayOf(message.createdAt)
        val before = messages.getOrNull(index + 1)
        if (before == null || dayOf(before.createdAt) != day) add(Entry.Day(day))
    }
}
