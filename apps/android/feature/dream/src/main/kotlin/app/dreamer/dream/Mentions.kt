package app.dreamer.dream

import app.dreamer.data.Author
import app.dreamer.data.Comment

internal data class MentionQuery(val start: Int, val text: String)

internal data class TextPart(val text: String, val mentioned: Author?)

private val openMention = Regex("""(?:^|[^A-Za-z0-9_.])@([^\s@]*)$""")
private val mention = Regex("@[a-z0-9_]+")

internal fun findMention(text: String, caret: Int): MentionQuery? {
    val query = openMention.find(text.take(caret))?.groupValues?.get(1) ?: return null
    return MentionQuery(caret - query.length - 1, query)
}

internal fun completeMention(text: String, query: MentionQuery, handle: String): Pair<String, Int> {
    val before = "${text.take(query.start)}@$handle "
    return before + text.drop(query.start + 1 + query.text.length).trimStart() to before.length
}

internal fun splitMentions(text: String, mentions: List<Author>): List<TextPart> {
    val known = mentions.associateBy { "@${it.handle}" }
    val parts = mutableListOf<TextPart>()
    var end = 0
    for (found in mention.findAll(text)) {
        if (found.range.first > end) parts += TextPart(text.substring(end, found.range.first), null)
        parts += TextPart(found.value, known[found.value])
        end = found.range.last + 1
    }
    if (end < text.length) parts += TextPart(text.substring(end), null)
    return parts
}

internal fun participantsOf(author: Author?, comments: List<Comment>): List<Author> =
    (listOfNotNull(author) + comments.mapNotNull(Comment::author)).associateBy(Author::handle).values.toList()

internal fun List<Author>.matching(query: MentionQuery?) =
    if (query == null) emptyList() else filter { it.handle.contains(query.text, true) || it.name.contains(query.text, true) }
