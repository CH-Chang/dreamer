package app.dreamer.data

import android.content.Context
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.time.Duration
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeSource
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

private class Run(var artwork: Artwork) {
    var job: Job? = null
    var file: File? = null
    var type = ""
    var source: String? = null
}

private val checkEvery = 10.seconds
private val checkSlowly = 1.minutes
private val usualWatch = 30.minutes
private val longestWatch = 24.hours

@Singleton
class ArtworkStudio @Inject internal constructor(
    @ApplicationContext context: Context,
    private val artworks: ArtworkRepository,
    private val sessions: SessionStore,
    private val own: OwnAi,
    private val google: GoogleAccess,
    private val drive: Drive,
    private val media: MediaFiles,
    private val scope: CoroutineScope,
) {
    private val folder = File(context.cacheDir, "studio")
    private val runs = ConcurrentHashMap<String, Run>()
    private val wakes = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    private val shown = MutableStateFlow(emptyMap<String, Generation>())
    private val finished = MutableStateFlow<Artwork?>(null)

    val generations = shown.asStateFlow()
    val finishedVideo = finished.asStateFlow()

    init {
        scope.launch {
            sessions.session.map { it?.user?.id }.distinctUntilChanged().drop(1).collect {
                runs.values.forEach { it.job?.cancel() }
                runs.clear()
                shown.value = emptyMap()
                finished.value = null
            }
        }
    }

    fun wake() {
        wakes.tryEmit(Unit)
    }

    suspend fun generate(dream: Dream, kind: ArtworkKind) {
        val mode = user().aiMode
        authorize(mode)
        val withKey = mode == AiMode.Custom && own.hasKey()
        val run = Run(artworks.begin(dream.id, kind, mode, withKey))
        perform(run) { if (kind == ArtworkKind.Comic) draw(run, dream.description) else film(run, dream.description) }
    }

    fun resume(artwork: Artwork) {
        if (!artwork.isWaitingForVideo) return
        val run = Run(artwork)
        if (runs.putIfAbsent(artwork.id, run) == null) perform(run) { watch(run) }
    }

    suspend fun proceed(id: String) {
        val run = runs[id] ?: return
        authorize(run.artwork.mode)
        perform(run) { if (run.file == null) watch(run) else store(run) }
    }

    suspend fun abandon(artwork: Artwork) {
        val source = runs[artwork.id]?.source
        drop(artwork.id)
        markFailed(artwork)
        if (source != null) drive.delete(source)
    }

    private suspend fun user() = sessions.current()?.user ?: throw noticeOf("登入狀態已變更，請重新登入")

    private suspend fun authorize(mode: AiMode) {
        google.authorize(GoogleAccess.DRIVE)
        if (mode == AiMode.Custom) own.authorize()
    }

    private fun show(run: Run, phase: GenerationPhase, message: String = "") =
        shown.update { it + (run.artwork.id to Generation(run.artwork, phase, message)) }

    private fun drop(id: String) {
        runs[id]?.let { run ->
            run.job?.cancel()
            forget(run)
        }
        shown.update { it - id }
    }

    private fun perform(run: Run, work: suspend () -> Unit) {
        runs[run.artwork.id] = run
        show(run, GenerationPhase.Working)
        run.job = scope.launch {
            try {
                work()
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                settle(run, error)
            }
        }
    }

    private suspend fun settle(run: Run, error: Exception) {
        when {
            error.needsGoogleAccess && (run.file != null || run.artwork.operation.isNotEmpty()) ->
                show(run, GenerationPhase.Blocked, error.notice)
            error.isSettled -> {
                forget(run)
                val latest = attempt { artworks.find(run.artwork) }
                val kept = (latest as? Loaded.Ready)?.value?.url
                run.source?.takeIf { it != kept }?.let { drive.delete(it) }
                artworks.refresh()
            }
            run.file != null -> show(run, GenerationPhase.Unsaved, error.notice)
            else -> {
                runs.remove(run.artwork.id)
                show(run, GenerationPhase.Failed, error.notice)
                attempt { markFailed(run.artwork) }
            }
        }
    }

    private fun forget(run: Run) {
        runs.remove(run.artwork.id)
        shown.update { it - run.artwork.id }
        run.file?.delete()
    }

    private suspend fun markFailed(artwork: Artwork) {
        if (artworks.find(artwork)?.status == ArtworkStatus.Generating) artworks.fail(artwork.id)
        artworks.refresh()
    }

    private suspend fun draw(run: Run, description: String) {
        val answer = with(run.artwork) {
            if (mode == AiMode.System) artworks.make(id)
            else elsewhere { own.call(kind, model, options, artworkPrompt(kind, description, user().language)) }
        }
        keep(run, readImage(answer) ?: throw noticeOf("AI 沒有畫出圖片，請調整夢境內容後再試"))
        store(run)
    }

    private suspend fun film(run: Run, description: String) {
        var operation = CLAIMED
        with(run.artwork) {
            if (mode == AiMode.System) artworks.make(id) else {
                val prompt = artworkPrompt(kind, description, user().language)
                operation = readOperation(elsewhere { own.call(kind, model, options, prompt) })
                if (operation.isEmpty()) throw noticeOf("AI 沒有開始製作影片，請再試一次")
                artworks.setOperation(id, operation)
            }
        }
        run.artwork = run.artwork.copy(operation = operation)
        artworks.refresh()
        show(run, GenerationPhase.Working)
        rest(checkEvery)
        watch(run)
    }

    private suspend fun watch(run: Run) {
        show(run, GenerationPhase.Working)
        val start = TimeSource.Monotonic.markNow()
        while (start.elapsedNow() < longestWatch) {
            when (val video = check(run.artwork)) {
                null, VideoState.Running -> rest(if (start.elapsedNow() < usualWatch) checkEvery else checkSlowly)
                is VideoState.Failed -> throw noticeOf(video.notice)
                is VideoState.Done -> {
                    keep(run, video.media)
                    return store(run)
                }
            }
        }
        throw noticeOf(VIDEO_EXPIRED)
    }

    private suspend fun check(artwork: Artwork): VideoState? = try {
        readVideo(if (artwork.mode == AiMode.System) artworks.check(artwork.id) else own.check(artwork.model, artwork.operation))
    } catch (error: IOException) {
        when {
            error.isPassing -> null
            artwork.mode == AiMode.System || error.needsGoogleAccess -> throw error
            error is ApiException && error.status == 404 -> throw noticeOf(VIDEO_EXPIRED)
            else -> throw noticeOf(error.notice)
        }
    }

    private suspend fun rest(time: Duration) = withTimeoutOrNull(time) { wakes.first() }

    private suspend fun keep(run: Run, result: Media) = withContext(Dispatchers.IO) {
        run.type = result.mimeType
        run.file = result.save(folder, run.artwork.id)
    }

    private suspend fun store(run: Run) {
        show(run, GenerationPhase.Saving)
        val file = run.file ?: return
        val source = run.source ?: elsewhere { drive.upload(file, run.type, nameOf(run.artwork, file), folderOf(run.artwork)) }
        run.source = source
        media.remember(source, file)
        val artwork = artworks.finish(run.artwork.id, source)
        forget(run)
        if (artwork.kind == ArtworkKind.Video) finished.value = artwork
    }

    private fun nameOf(artwork: Artwork, file: File) =
        "夢貘-${if (artwork.kind == ArtworkKind.Comic) "漫畫" else "影片"}-${artwork.createdAt.take(10)}.${file.extension}"

    private fun folderOf(artwork: Artwork) = if (artwork.kind == ArtworkKind.Comic) Subfolder.Comic else Subfolder.Video
}
