package app.dreamer.messages

import java.net.URI

internal data class TextPart(val text: String, val href: String? = null, val dreamId: String? = null)

private val link = Regex("""https?://[^\s<>"「」『』（）、。，！？；：]+""")
private val trailing = Regex("""[.,!?;:)\]]+$""")
private val dream = Regex("""^[\w-]+(?=$|[/?#])""")

private fun isAddress(text: String) = runCatching { URI(text).host != null }.getOrDefault(false)

internal fun splitLinks(text: String, dreams: String): List<TextPart> = buildList {
    var end = 0
    for (match in link.findAll(text)) {
        val href = match.value.replace(trailing, "")
        if (!isAddress(href)) continue
        val start = match.range.first
        if (start > end) add(TextPart(text.substring(end, start)))
        val dreamId = if (href.startsWith(dreams)) dream.find(href.removePrefix(dreams))?.value else null
        add(TextPart(href, href, dreamId))
        end = start + href.length
    }
    if (end < text.length) add(TextPart(text.substring(end)))
}
