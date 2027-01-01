package app.dreamer.ui

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private val longDay = DateTimeFormatter.ofPattern("M月d日 EEEE", Locale.TAIWAN)
private val shortDay = DateTimeFormatter.ofPattern("yyyy/M/d", Locale.TAIWAN)
private val clock = DateTimeFormatter.ofPattern("HH:mm", Locale.TAIWAN)
private val moment = DateTimeFormatter.ofPattern("yyyy/M/d ah:mm:ss", Locale.TAIWAN)

private fun at(timestamp: String) = Instant.parse(timestamp).atZone(ZoneId.systemDefault())

fun dateLabel(date: LocalDate): String = longDay.format(date)

fun dayOf(timestamp: String): LocalDate = at(timestamp).toLocalDate()

fun localDate(timestamp: String): String = shortDay.format(at(timestamp))

fun localTime(timestamp: String): String = moment.format(at(timestamp))

fun clockTime(timestamp: String): String = clock.format(at(timestamp))

fun relativeDay(date: LocalDate, today: LocalDate = LocalDate.now()) = when {
    date == today -> "今天"
    date == today.minusDays(1) -> "昨天"
    date.year == today.year -> dateLabel(date)
    else -> "${date.year}年${dateLabel(date)}"
}
