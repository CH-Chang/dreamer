package app.dreamer.data

import java.io.IOException

enum class GenerationPhase { Working, Saving, Blocked, Unsaved, Failed }

data class Generation(val artwork: Artwork, val phase: GenerationPhase, val message: String = "")

enum class ArtworkState { Busy, Blocked, Unsaved, Interrupted, Failed }

data class ArtworkProgress(val artwork: Artwork, val generation: Generation?) {
    val state = when {
        generation?.phase == GenerationPhase.Blocked -> ArtworkState.Blocked
        generation?.phase == GenerationPhase.Unsaved -> ArtworkState.Unsaved
        artwork.status != ArtworkStatus.Generating || generation?.phase == GenerationPhase.Failed -> ArtworkState.Failed
        generation != null || artwork.isWaitingForVideo -> ArtworkState.Busy
        else -> ArtworkState.Interrupted
    }
}

data class DreamArt(
    val finished: List<Artwork> = emptyList(),
    val lost: List<Artwork> = emptyList(),
    val unfinished: List<ArtworkProgress> = emptyList(),
) {
    val isBusy get() = unfinished.any { it.state == ArtworkState.Busy }
    val isEmpty get() = finished.isEmpty() && lost.isEmpty() && unfinished.isEmpty()
}

fun artOf(artworks: List<Artwork>, generations: Map<String, Generation>): DreamArt {
    val latest = artworks.groupBy(Artwork::kind).mapValues { it.value.first().id }
    return DreamArt(
        finished = artworks.filter(Artwork::isShown),
        lost = artworks.filter { it.status == ArtworkStatus.Lost },
        unfinished = artworks.filter {
            val isEnded = it.isShown || it.status == ArtworkStatus.Lost
            !isEnded && (it.status == ArtworkStatus.Generating || latest[it.kind] == it.id)
        }.map { ArtworkProgress(it, generations[it.id]) },
    )
}

private const val TOO_MANY = 429

internal val Throwable.isPassing
    get() = when (this) {
        is ApiException -> !needsGoogleAccess && (status == 0 || status == TOO_MANY || status >= 500)
        else -> this is IOException
    }

internal val Throwable.isSettled get() = this is ApiException && (status == 404 || status == 409)

internal suspend fun <T> elsewhere(work: suspend () -> T): T = try {
    work()
} catch (error: ApiException) {
    throw if (error.needsGoogleAccess) error else noticeOf(error.notice)
}
