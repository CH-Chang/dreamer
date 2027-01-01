package app.dreamer.engraving

import kotlin.math.abs

enum class CoverKind(words: String) {
    Sea("[海魚浪潮船島鯨溺]|河|湖|游泳|水底|沙灘|ocean|\\bsea\\b|swim|fish"),
    Flight("[飛翅鳥]|羽毛|飄浮|漂浮|墜落|雲|\\bfl(y|ying|ew|ight)\\b|bird|wing"),
    Forest("[森樹葉鹿林]|草原|花園|\\bforest|\\btrees?\\b|leaf|leaves"),
    House("[家屋門窗]|房間|房子|學校|教室|圖書館|樓梯|廚房|house|room|door|school"),
    Road("[路橋車]|走廊|旅行|街|road|street|train|\\bcar\\b"),
    Night("[夜星]|月亮|月光|宇宙|night|\\bstars?\\b|moon"),
    ;

    internal val words = Regex(words, RegexOption.IGNORE_CASE)
}

fun coverOf(title: String, content: String, id: String): CoverKind {
    val text = "$title $title $content"
    val best = CoverKind.entries.maxBy { it.words.findAll(text).count() }
    return if (best.words.containsMatchIn(text)) best else CoverKind.entries[abs(hashOf(id)) % CoverKind.entries.size]
}
