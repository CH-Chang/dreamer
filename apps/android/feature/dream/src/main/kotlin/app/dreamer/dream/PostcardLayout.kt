package app.dreamer.dream

internal enum class CardShape(val label: String, val hint: String) {
    Postcard("明信片", "148 × 100 公釐，300 dpi，可以直接拿去印。"),
    Bookplate("藏書票", "80 × 120 公釐，300 dpi，印在貼紙上就能貼進書裡。"),
}

internal data class Frame(val left: Float, val top: Float, val width: Float, val height: Float)

internal const val MARGIN = 70
private const val LONG = 1748
private const val SHORT = 1181
private const val PLATE_WIDTH = 945
private const val PLATE_HEIGHT = 1417

internal data class CardLayout(val width: Int, val height: Int, val footer: Int) {
    val boxWidth get() = width - MARGIN * 2
    val boxHeight get() = height - MARGIN * 2 - footer

    fun fit(pictureWidth: Int, pictureHeight: Int): Frame {
        val scale = minOf(boxWidth.toFloat() / pictureWidth, boxHeight.toFloat() / pictureHeight)
        val fitted = pictureWidth * scale to pictureHeight * scale
        return Frame((width - fitted.first) / 2, MARGIN + (boxHeight - fitted.second) / 2, fitted.first, fitted.second)
    }
}

internal fun layoutOf(shape: CardShape, isUpright: Boolean) = when {
    shape == CardShape.Bookplate -> CardLayout(PLATE_WIDTH, PLATE_HEIGHT, 300)
    isUpright -> CardLayout(SHORT, LONG, 150)
    else -> CardLayout(LONG, SHORT, 150)
}

internal fun cardDay(date: String) = date.split('-').joinToString(".") { it.toInt().toString() }
