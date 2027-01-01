package app.dreamer.dream

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.text.TextPaint
import android.text.TextUtils
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.core.graphics.createBitmap
import app.dreamer.data.Dream
import app.dreamer.engraving.engrave
import app.dreamer.ui.Palette
import java.io.File
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext

internal class Card(val shape: CardShape, val dream: Dream, val comic: File?, val owner: String)

private const val DETAIL = 2.0
private const val LARGEST_COMIC = 2_048

private class Writer(private val canvas: Canvas) {
    fun write(text: String, x: Float, y: Float, size: Float, color: Color, room: Float, align: Paint.Align) {
        val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = size
            textAlign = align
            this.color = color.toArgb()
            typeface = if (size > 40) Typeface.create("sans-serif-medium", Typeface.NORMAL) else Typeface.DEFAULT
        }
        val middle = y - (paint.ascent() + paint.descent()) / 2
        canvas.drawText(TextUtils.ellipsize(text, paint, room, TextUtils.TruncateAt.END).toString(), x, middle, paint)
    }
}

private fun read(file: File): Bitmap {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, options)
    options.inSampleSize = 1
    while (maxOf(options.outWidth, options.outHeight) / (options.inSampleSize * 2) >= LARGEST_COMIC) options.inSampleSize *= 2
    options.inJustDecodeBounds = false
    return BitmapFactory.decodeFile(file.path, options) ?: throw IOException("Unreadable picture")
}

internal suspend fun paint(card: Card, palette: Palette): Bitmap = withContext(Dispatchers.Default) {
    val comic = card.comic?.takeIf { card.shape == CardShape.Postcard }?.let { withContext(Dispatchers.IO) { read(it) } }
    val layout = layoutOf(card.shape, isUpright = comic != null && comic.height > comic.width)
    val picture = createBitmap(layout.width, layout.height)
    val canvas = Canvas(picture)
    canvas.drawColor(palette.ground.toArgb())
    if (comic == null) {
        val dream = card.dream
        val print = engrave(dream.engraving, dream.id, layout.boxWidth, layout.boxHeight, DETAIL, palette.ink)
        canvas.drawBitmap(print, null, RectF(MARGIN.toFloat(), MARGIN.toFloat(), MARGIN + layout.boxWidth.toFloat(), MARGIN + layout.boxHeight.toFloat()), null)
    } else {
        val (left, top, width, height) = layout.fit(comic.width, comic.height)
        canvas.drawBitmap(comic, null, RectF(left, top, left + width, top + height), Paint(Paint.FILTER_BITMAP_FLAG))
        comic.recycle()
    }
    ensureActive()
    if (card.shape == CardShape.Bookplate) signPlate(canvas, layout, card, palette) else signPostcard(canvas, layout, card, palette)
    picture
}

private fun signPlate(canvas: Canvas, layout: CardLayout, card: Card, palette: Palette) {
    val edge = MARGIN / 2f
    val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 3f
        color = palette.accent.toArgb()
    }
    canvas.drawRect(edge, edge, layout.width - edge, layout.height - edge, ring)
    val middle = layout.width / 2f
    val foot = layout.height - MARGIN.toFloat()
    val room = layout.boxWidth.toFloat()
    with(Writer(canvas)) {
        write("${card.owner}的藏書", middle, foot - 190, 60f, palette.fore, room, Paint.Align.CENTER)
        write(card.dream.title.ifEmpty { "無標題" }, middle, foot - 95, 36f, palette.dim, room, Paint.Align.CENTER)
        write("夢貘", middle, foot - 30, 28f, palette.accent, room, Paint.Align.CENTER)
    }
}

private fun signPostcard(canvas: Canvas, layout: CardLayout, card: Card, palette: Palette) {
    val line = layout.height - MARGIN - 45f
    with(Writer(canvas)) {
        write(card.dream.title.ifEmpty { "無標題" }, MARGIN.toFloat(), line, 52f, palette.fore, layout.boxWidth - 380f, Paint.Align.LEFT)
        write("${cardDay(card.dream.date)}　夢貘", layout.width - MARGIN.toFloat(), line, 34f, palette.dim, 360f, Paint.Align.RIGHT)
    }
}
