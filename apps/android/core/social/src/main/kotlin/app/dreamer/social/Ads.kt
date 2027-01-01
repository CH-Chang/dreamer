package app.dreamer.social

import app.dreamer.data.Shelf

const val CONTACT = "ch.chang.software@gmail.com"

data class Ad(
    val sponsor: String,
    val title: String,
    val text: String,
    val action: String,
    val address: String,
    val picture: String? = null,
)

interface AdSource {
    fun feed(slot: Int): Ad?
    fun explore(slot: Int): Ad?
}

private object Recruiting : AdSource {
    private val notice = Ad(
        sponsor = "夢貘",
        title = "廣告招募中",
        text = "這一格留給想走進夢裡的品牌。你的故事會和大家的夢排在一起。",
        action = "洽談合作",
        address = "mailto:$CONTACT?subject=%E5%A4%A2%E8%B2%98%E5%BB%A3%E5%91%8A%E5%90%88%E4%BD%9C",
    )

    override fun feed(slot: Int) = notice.takeIf { slot == 0 }
    override fun explore(slot: Int) = notice.takeIf { slot == 0 }
}

val adSource: AdSource = Recruiting

val Shelf.allowsAds get() = handle == null

class Rhythm(private val first: Int, private val every: Int) {
    internal fun slotAfter(index: Int): Int? {
        val past = index + 1 - first
        return if (past >= 0 && past % every == 0) past / every else null
    }
}

val feedRhythm = Rhythm(first = 3, every = 8)
val exploreRhythm = Rhythm(first = 6, every = 24)

fun <T, R> List<T>.weave(rhythm: Rhythm, adAt: (Int) -> Ad?, item: (T) -> R, ad: (Int, Ad) -> R): List<R> = buildList {
    this@weave.forEachIndexed { index, value ->
        add(item(value))
        if (index == this@weave.lastIndex) return@forEachIndexed
        val slot = rhythm.slotAfter(index) ?: return@forEachIndexed
        adAt(slot)?.let { add(ad(slot, it)) }
    }
}
