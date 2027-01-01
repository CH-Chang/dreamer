package app.dreamer.explore

import org.junit.Assert.assertEquals
import org.junit.Test

class ExcerptTest {
    @Test
    fun `short text is kept and its spaces are joined`() = assertEquals("海 很黑", excerptOf(" 海\n\n很黑 "))

    @Test
    fun `long text is cut`() = assertEquals("夢".repeat(140) + "…", excerptOf("夢".repeat(141)))

    @Test
    fun `a date is read without its year`() = assertEquals("1 月 5 日", monthDay("2027-01-05"))
}
