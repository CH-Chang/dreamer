package app.dreamer.dream

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Action
import app.dreamer.data.AiGuide
import app.dreamer.data.Artwork
import app.dreamer.data.ArtworkKind
import app.dreamer.data.ArtworkRepository
import app.dreamer.data.ArtworkStudio
import app.dreamer.data.Dream
import app.dreamer.data.Loaded
import app.dreamer.data.MediaFiles
import app.dreamer.data.noticeOf
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.stateIn

internal val ArtworkKind.label get() = if (this == ArtworkKind.Comic) "漫畫" else "影片"

@HiltViewModel
internal class ArtViewModel @Inject constructor(
    private val studio: ArtworkStudio,
    private val artworks: ArtworkRepository,
    private val media: MediaFiles,
    private val guide: AiGuide,
) : ViewModel() {
    val usage = ArtworkKind.entries.associateWith {
        artworks.usage(it).stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Loaded.Waiting)
    }

    fun action() = Action(viewModelScope)

    suspend fun file(source: String, onProgress: (Float) -> Unit) = media.file(source, onProgress)

    suspend fun generate(dream: Dream, kind: ArtworkKind): Boolean {
        if (guide.isNeeded()) return false
        studio.generate(dream, kind)
        return true
    }

    fun resume(artworks: List<Artwork>) = artworks.forEach(studio::resume)

    suspend fun proceed(artwork: Artwork) = studio.proceed(artwork.id)

    suspend fun abandon(artwork: Artwork) = studio.abandon(artwork)

    suspend fun restore(artwork: Artwork) = artworks.restore(artwork.id)

    suspend fun remove(artwork: Artwork) = artworks.delete(artwork.id)

    suspend fun save(context: Context, artwork: Artwork, title: String) = context.savePicture(fileOf(artwork), title)

    suspend fun share(context: Context, artwork: Artwork, title: String) = context.sharePicture(fileOf(artwork), title)

    private suspend fun fileOf(artwork: Artwork) =
        if (artwork.url.startsWith("drive://")) media.file(artwork.url) else throw noticeOf("這個檔案無法下載")
}
