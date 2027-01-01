package app.dreamer.engraving

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

private const val PROBE_MS = 2000L
private const val PROBE_FRAMES = 10
private const val SLOW_FRAME_MS = 45L
private const val SLEEP_MS = 5000L

internal class PaceMeter {
    private var last = 0L
    private var spent = 0L
    private var frames = 0
    private var slowFrames = 0

    fun isSlowAfter(now: Long): Boolean {
        val gap = if (last == 0L) 0 else now - last
        last = now
        if (gap == 0L || gap > SLEEP_MS) return false
        spent += gap
        frames++
        if (gap > SLOW_FRAME_MS) slowFrames++
        if (spent < PROBE_MS || frames < PROBE_FRAMES) return false
        val isSlow = slowFrames > frames / 2
        spent = 0
        frames = 0
        slowFrames = 0
        return isSlow
    }
}

object Pace {
    var isSlow by mutableStateOf(false)
        internal set
}
