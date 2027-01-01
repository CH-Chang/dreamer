package app.dreamer.diary

import app.dreamer.data.Category
import app.dreamer.data.Dream
import java.time.LocalDate
import java.time.YearMonth

internal data class Query(
    val tags: List<String> = emptyList(),
    val since: LocalDate? = null,
    val to: LocalDate? = null,
    val text: String = "",
    val unread: List<String> = emptyList(),
)

private val spaces = Regex("\\s+")
private val datePattern = Regex("""(\d{4})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?""")

private fun dateOf(value: String, isEnd: Boolean): LocalDate? {
    val (year, month, day) = datePattern.matchEntire(value)?.destructured ?: return null
    val shownMonth = month.ifEmpty { if (isEnd) "12" else "1" }.toInt()
    if (shownMonth !in 1..12) return null
    val length = YearMonth.of(year.toInt(), shownMonth).lengthOfMonth()
    val shownDay = day.ifEmpty { if (isEnd) "$length" else "1" }.toInt()
    return if (shownDay in 1..length) LocalDate.of(year.toInt(), shownMonth, shownDay) else null
}

internal fun queryOf(input: String): Query {
    val words = mutableListOf<String>()
    val query = input.trim().split(spaces).filter(String::isNotEmpty).fold(Query()) { query, token ->
        when {
            token[0] == '#' || token[0] == '＃' -> query.copy(tags = query.tags + listOf(token.drop(1)).filter(String::isNotEmpty))
            token.startsWith("since:") -> dateOf(token.drop(6), isEnd = false)
                ?.let { query.copy(since = it) } ?: query.copy(since = null, unread = query.unread + token)
            token.startsWith("to:") -> dateOf(token.drop(3), isEnd = true)
                ?.let { query.copy(to = it) } ?: query.copy(to = null, unread = query.unread + token)
            else -> query.also { words += token }
        }
    }
    return query.copy(text = words.joinToString(" "))
}

internal fun List<Dream>.matching(query: Query, categories: List<Category>): List<Dream> {
    val names = query.tags.mapTo(HashSet(), String::lowercase)
    val ids = categories.filter { it.name.lowercase() in names }.mapTo(HashSet(), Category::id)
    return filter { dream ->
        val date = LocalDate.parse(dream.date)
        (names.isEmpty() || dream.tags.any(ids::contains)) &&
            (query.since == null || date >= query.since) &&
            (query.to == null || date <= query.to) &&
            (dream.title.contains(query.text, ignoreCase = true) || dream.description.contains(query.text, ignoreCase = true))
    }
}
