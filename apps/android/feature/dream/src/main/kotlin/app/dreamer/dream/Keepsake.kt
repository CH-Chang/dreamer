package app.dreamer.dream

import app.dreamer.data.Dream
import app.dreamer.engraving.hashOf
import app.dreamer.engraving.seeded

internal enum class KeepsakeKind(val label: String) {
    Book("一本書"),
    Music("一首曲子"),
    Poem("一首詩"),
    Painting("一幅畫"),
    Deed("一件小事"),
}

internal data class Keepsake(
    val id: String,
    val omen: String,
    val kind: KeepsakeKind,
    val name: String,
    val by: String?,
    val note: String,
)

private val heavyOmens =
    setOf("falling", "chase", "teeth", "fire", "departed", "ghost", "monster", "death", "baby", "apocalypse")

private val heavyWords = Regex(
    "溺|淹|洪水|自殺|自杀|自殘|自残|輕生|轻生|流血|鮮血|鲜血|強暴|强暴|性侵|家暴|流產|流产|醫院|医院|癌|車禍|车祸|咬我|" +
        "drown|suicid|self-harm|\\brap(e|ed|ist)\\b|blood|abus|miscarr|hospital|cancer",
    RegexOption.IGNORE_CASE,
)

internal fun keepsakeFor(dream: Dream, things: List<Keepsake> = keepsakes): Keepsake? {
    val text = "${dream.title}\n${dream.description}"
    val omens = findOmens(text)
    if (heavyWords.containsMatchIn(text) || omens.any(heavyOmens::contains)) return null
    return things.filter { it.omen in omens }.maxByOrNull { seeded(hashOf("${dream.id} ${it.id}"))() }
}
