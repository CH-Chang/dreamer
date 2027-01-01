package app.dreamer.social

import androidx.compose.ui.unit.IntRect
import app.dreamer.data.Artwork
import app.dreamer.data.ArtworkKind
import app.dreamer.data.Dream
import app.dreamer.data.MediaKind
import app.dreamer.data.Visibility
import app.dreamer.data.coverOf

sealed interface Tile {
    val id: String

    data class OfDream(
        override val id: String,
        val title: String,
        val description: String,
        val cover: Artwork?,
        val author: String?,
        val isPrivate: Boolean,
    ) : Tile {
        val name get() = title.ifEmpty { description.take(NAME_LENGTH) }
        val excerpt get() = if (title.isEmpty()) "" else description.take(EXCERPT_LENGTH)
    }

    data class OfAd(override val id: String, val ad: Ad) : Tile
}

private const val NAME_LENGTH = 40
private const val EXCERPT_LENGTH = 60
private const val BIG_EVERY = 4

fun Dream.tile(kind: MediaKind? = null): Tile =
    Tile.OfDream(id, title, description, coverOf(kind), author?.name, visibility == Visibility.Private)

internal data class Cell(val row: Int, val column: Int, val isTall: Boolean = false, val isWide: Boolean = false)

internal val Tile.artworkKind get() = (this as? Tile.OfDream)?.cover?.kind

internal fun arrange(covers: List<ArtworkKind?>, columns: Int): List<Cell> {
    val taken = HashSet<Int>()
    var next = 0
    var sinceBig = BIG_EVERY - 1
    return covers.map { cover ->
        while (next in taken) next++
        val start = next++
        val cell = Cell(start / columns, start % columns)
        sinceBig++
        when {
            cover == null || sinceBig < BIG_EVERY -> cell
            cover == ArtworkKind.Comic -> {
                taken += start + columns
                sinceBig = 0
                cell.copy(isTall = true)
            }
            next % columns == 0 || next in taken -> cell
            else -> {
                next++
                sinceBig = 0
                cell.copy(isWide = true)
            }
        }
    }
}

internal class Arrangement(cells: List<Cell>, columns: Int, width: Int, side: Int, private val gap: Int) {
    private val size = (width - side * 2 - gap * (columns - 1)) / columns

    val rects = cells.map { cell ->
        val left = side + cell.column * (size + gap)
        val top = cell.row * (size + gap)
        val right = left + if (cell.isWide) size * 2 + gap else size
        val bottom = top + if (cell.isTall) size * 2 + gap else size
        IntRect(left, top, right, bottom)
    }

    val height = rects.maxOfOrNull(IntRect::bottom) ?: 0

    private val reach = size * 2 + gap

    fun within(from: Int, to: Int): IntRange {
        val start = rects.indexFrom(from - reach)
        return start until rects.indexFrom(to)
    }

    private fun List<IntRect>.indexFrom(top: Int): Int {
        var low = 0
        var high = size
        while (low < high) {
            val middle = (low + high) ushr 1
            if (this[middle].top < top) low = middle + 1 else high = middle
        }
        return low
    }
}
