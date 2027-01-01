package app.dreamer.explore

import java.text.BreakIterator
import java.time.LocalDate

private const val EXCERPT_LENGTH = 140
private val spaces = Regex("\\s+")

internal fun excerptOf(text: String): String {
    val plain = text.replace(spaces, " ").trim()
    val breaks = BreakIterator.getCharacterInstance().apply { setText(plain) }
    val end = breaks.next(EXCERPT_LENGTH)
    return if (end == BreakIterator.DONE || end == plain.length) plain else plain.take(end) + "…"
}

internal fun monthDay(date: String) = LocalDate.parse(date).let { "${it.monthValue} 月 ${it.dayOfMonth} 日" }
