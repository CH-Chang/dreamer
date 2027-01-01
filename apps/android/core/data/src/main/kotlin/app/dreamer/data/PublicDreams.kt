package app.dreamer.data

import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.serialization.Serializable

@Serializable
enum class MediaKind { Comic, Video, Text }

@Serializable
data class Shelf(val handle: String? = null, val isFollowing: Boolean = false)

@Serializable
private data class FeedOptions(val following: Boolean)

data class Listing(
    val dreams: List<Dream> = emptyList(),
    val cursor: String? = null,
    val isLoading: Boolean = false,
    val isEnded: Boolean = false,
    val notice: String? = null,
) {
    val needsMore get() = !isLoading && !isEnded && notice == null
}

fun Dream.coverOf(kind: MediaKind?) = when (kind) {
    null -> cover
    MediaKind.Comic -> artworks.firstOrNull { it.isShown && it.kind == ArtworkKind.Comic }
    MediaKind.Video -> artworks.firstOrNull { it.isShown && it.kind == ArtworkKind.Video }
    MediaKind.Text -> null
}

fun Dream.isOf(kind: MediaKind?) = when (kind) {
    null -> true
    MediaKind.Text -> cover == null
    else -> coverOf(kind) != null
}

@Singleton
class PublicDreams @Inject internal constructor(private val api: Api) {
    private val listings = MutableStateFlow(emptyMap<Shelf, Listing>())

    fun listing(shelf: Shelf): Flow<Listing> = listings.map { it[shelf] ?: Listing() }.distinctUntilChanged()

    fun now(shelf: Shelf) = listings.value[shelf] ?: Listing()

    suspend fun loadMore(shelf: Shelf) {
        val former = now(shelf)
        if (former.isLoading || former.isEnded) return
        val pending = former.copy(isLoading = true, notice = null)
        put(shelf, pending)
        try {
            when (val result = attempt { page(shelf, former.cursor) }) {
                is Loaded.Ready -> settle(shelf, former.cursor) { listing ->
                    val known = listing.dreams.mapTo(HashSet(), Dream::id)
                    listing.copy(
                        dreams = listing.dreams + result.value.items.filter { known.add(it.id) },
                        cursor = result.value.nextCursor,
                        isEnded = result.value.nextCursor == null,
                    )
                }
                is Loaded.Failed -> settle(shelf, former.cursor) { it.copy(notice = result.notice) }
                Loaded.Waiting -> Unit
            }
        } finally {
            if (now(shelf).isLoading) settle(shelf, former.cursor) { it }
        }
    }

    suspend fun refresh(shelf: Shelf) = when (val result = attempt { page(shelf, null) }) {
        is Loaded.Ready -> {
            val (items, cursor) = result.value
            put(shelf, Listing(items.distinctBy(Dream::id), cursor, isEnded = cursor == null))
        }
        is Loaded.Failed -> put(shelf, now(shelf).copy(notice = result.notice))
        Loaded.Waiting -> Unit
    }

    fun reset(shelf: Shelf) = listings.update { it - shelf }

    fun clear() = listings.update { emptyMap() }

    fun update(dream: Dream) = when (dream.visibility) {
        Visibility.Private -> forget(dream.id)
        Visibility.Public -> change { dreams ->
            dreams.map { if (it.id == dream.id) dream.copy(author = it.author, commentCount = it.commentCount) else it }
        }
    }

    fun forget(id: String) = change { dreams -> dreams.filter { it.id != id } }

    fun forgetAuthor(handle: String) = change { dreams -> dreams.filter { it.author?.handle != handle } }

    fun addComments(id: String, amount: Int) = change { dreams ->
        dreams.map { if (it.id == id) it.copy(commentCount = it.commentCount + amount) else it }
    }

    private suspend fun page(shelf: Shelf, cursor: String?): Page<Dream> = if (shelf.handle == null) {
        api.call("dreams/feed", api.argument(cursor), api.argument(FeedOptions(shelf.isFollowing)))
    } else {
        api.call("dreams/listPublic", api.argument(shelf.handle), api.argument(cursor))
    }

    private fun put(shelf: Shelf, listing: Listing) = listings.update { it + (shelf to listing) }

    private fun settle(shelf: Shelf, cursor: String?, change: (Listing) -> Listing) = listings.update { all ->
        val listing = all[shelf]
        if (listing == null || listing.cursor != cursor) all else all + (shelf to change(listing).copy(isLoading = false))
    }

    private fun change(change: (List<Dream>) -> List<Dream>) = listings.update { all ->
        all.mapValues { (_, listing) -> listing.copy(dreams = change(listing.dreams)) }
    }
}
