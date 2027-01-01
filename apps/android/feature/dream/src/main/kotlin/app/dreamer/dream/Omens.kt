package app.dreamer.dream

internal val omenWords = linkedMapOf(
    "sea" to listOf("海", "浪", "沙灘", "沙滩", "ocean", "beach", "waves"),
    "flying" to listOf("飛行", "飛起", "飛翔", "飛過", "飛到", "在飛", "飛上", "会飞", "飞行", "飞起", "漂浮", "flying", "i flew"),
    "falling" to listOf("墜落", "掉下", "摔下", "跌落", "坠落", "下墜", "falling", "i fell"),
    "chase" to listOf("追趕", "追逐", "被追", "追我", "追殺", "逃跑", "追赶", "追杀", "chasing", "chased"),
    "teeth" to listOf("牙齒", "掉牙", "牙齿", "teeth", "tooth"),
    "school" to listOf("學校", "教室", "同學", "老師", "学校", "同学", "老师", "school", "classroom"),
    "exam" to listOf("考試", "考卷", "考试", "測驗", "exam"),
    "lost" to listOf("迷路", "迷宮", "找不到路", "迷宫", "got lost", "maze"),
    "snake" to listOf("蛇", "蟒", "snake"),
    "cat" to listOf("貓", "猫", " cat ", "kitten"),
    "dog" to listOf("狗", " dog ", "puppy"),
    "fire" to listOf("火災", "著火", "火焰", "大火", "燃燒", "火灾", "着火", "燃烧", "burning", "on fire"),
    "water" to listOf("水裡", "水中", "淹水", "洪水", "游泳", "水里", "溺", "flood", "swimming", "underwater"),
    "elevator" to listOf("電梯", "电梯", "elevator"),
    "departed" to listOf("過世", "去世", "已故", "往生", "过世", "passed away", "late grandmother", "late grandfather"),
    "oldhome" to listOf("老家", "舊家", "以前住", "小時候的家", "旧家", "小时候的家", "childhood home", "old house"),
    "train" to listOf("火車", "列車", "捷運", "車站", "高鐵", "火车", "地铁", "车站", " train", "subway"),
    "forest" to listOf("森林", "樹林", "树林", "forest", " woods"),
    "moon" to listOf("月亮", "月光", "滿月", "满月", " moon"),
    "star" to listOf("星空", "星星", "銀河", "流星", "银河", " stars", "galaxy"),
    "rain" to listOf("下雨", "大雨", "暴雨", "雨中", " rain"),
    "snow" to listOf("下雪", "雪地", "大雪", "雪山", " snow"),
    "mountain" to listOf("爬山", "山上", "山頂", "高山", "山顶", "懸崖", "悬崖", "mountain", "cliff"),
    "river" to listOf("河流", "河邊", "溪", "瀑布", "河边", " river", "waterfall"),
    "bridge" to listOf("橋", "桥", "bridge"),
    "door" to listOf("一扇門", "門後", "開門", "打開門", "一扇门", "门后", " door"),
    "mirror" to listOf("鏡子", "镜子", "mirror"),
    "stairs" to listOf("樓梯", "階梯", "楼梯", "阶梯", "stairs", "staircase"),
    "car" to listOf("開車", "汽車", "車禍", "開著車", "开车", "汽车", "车祸", " car ", " driving"),
    "plane" to listOf("飛機", "飞机", "機場", "机场", "airplane", "airport"),
    "ship" to listOf("船", " boat", " ship "),
    "bird" to listOf("鳥", "鸟", " bird"),
    "fish" to listOf("魚", "鱼", "鯨", "鲸", " fish", "whale"),
    "insect" to listOf("蟲", "蝴蝶", "蜘蛛", "蟑螂", "虫", "insect", "spider", "butterfly"),
    "ghost" to listOf("鬼", "幽靈", "幽灵", "ghost"),
    "monster" to listOf("怪物", "怪獸", "怪兽", "殭屍", "僵尸", "monster", "zombie"),
    "death" to listOf("死掉", "死亡", "我死了", "葬禮", "葬礼", "funeral", "i died"),
    "wedding" to listOf("婚禮", "結婚", "婚礼", "结婚", "wedding"),
    "baby" to listOf("嬰兒", "寶寶", "懷孕", "婴儿", "宝宝", "怀孕", " baby", "pregnant"),
    "flower" to listOf("花園", "花海", "花朵", "開花", "花园", "flower", "garden"),
    "food" to listOf("吃飯", "好吃", "蛋糕", "餐廳", "吃饭", "餐厅", " eating", "restaurant"),
    "money" to listOf("撿到錢", "很多錢", "中獎", "鈔票", "中奖", "钞票", " money", "lottery"),
    "apocalypse" to listOf("末日", "地震", "海嘯", "爆炸", "海啸", "earthquake", "tsunami", "explosion"),
)

private val gaps = Regex("""[^\p{L}\p{N}]+""")

internal fun findOmens(text: String): List<String> {
    val searched = " ${text.lowercase().replace(gaps, " ")} "
    return omenWords.filterValues { words -> words.any { it in searched } }.keys.toList()
}
