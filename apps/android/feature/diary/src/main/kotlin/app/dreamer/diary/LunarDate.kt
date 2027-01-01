package app.dreamer.diary

import android.icu.util.ChineseCalendar
import java.time.LocalDate
import java.time.ZoneId
import java.util.Date

private val digits = listOf("一", "二", "三", "四", "五", "六", "七", "八", "九")
private val months = listOf("正") + digits.drop(1) + listOf("十", "十一", "十二")

internal fun lunarName(month: Int, isLeap: Boolean, day: Int): String {
    val name = when (day) {
        10 -> "初十"
        20 -> "二十"
        30 -> "三十"
        else -> listOf("初", "十", "廿")[day / 10] + digits[day % 10 - 1]
    }
    return "農曆${if (isLeap) "閏" else ""}${months[month - 1]}月$name"
}

internal fun lunarDate(date: LocalDate): String {
    val calendar = ChineseCalendar(Date.from(date.atTime(12, 0).atZone(ZoneId.systemDefault()).toInstant()))
    return lunarName(
        month = calendar.get(ChineseCalendar.MONTH) + 1,
        isLeap = calendar.get(ChineseCalendar.IS_LEAP_MONTH) == 1,
        day = calendar.get(ChineseCalendar.DAY_OF_MONTH),
    )
}
