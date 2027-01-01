package app.dreamer.messages

import app.dreamer.data.Message
import app.dreamer.ui.clockTime
import app.dreamer.ui.dayOf
import java.time.LocalDate
import java.util.Locale

internal const val ONCE_NAME = "只能看一次的照片"
internal const val MAX_MESSAGE_LENGTH = 2000
private const val MB = 1024.0 * 1024

internal fun clockLength(seconds: Number): String =
    seconds.toInt().let { String.format(Locale.ROOT, "%d:%02d", it / 60, it % 60) }

internal fun megabytes(bytes: Long): String = String.format(Locale.ROOT, "%.1f MB", (bytes / MB).coerceAtLeast(0.1))

internal fun shortTime(timestamp: String, today: LocalDate = LocalDate.now()): String {
    val day = dayOf(timestamp)
    return when {
        day == today -> clockTime(timestamp)
        day.year == today.year -> "${day.monthValue}/${day.dayOfMonth}"
        else -> "${day.year}/${day.monthValue}/${day.dayOfMonth}"
    }
}

internal val Message.excerpt: String
    get() {
        val content = text.ifEmpty { attachment?.run { if (once != null) ONCE_NAME else kind.label }.orEmpty() }
        return if (isMine) "你：$content" else content
    }
