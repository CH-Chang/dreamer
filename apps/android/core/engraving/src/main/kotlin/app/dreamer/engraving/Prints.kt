package app.dreamer.engraving

import android.graphics.Bitmap
import android.util.LruCache
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.ceil
import kotlin.math.min
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext

val LocalInk = staticCompositionLocalOf<Ink> { error("No ink") }

internal const val SHARPEST = 2f
private const val MOST_BYTES = 48 * 1024 * 1024
private const val SIZE_STEP = 16
private const val FADE_MS = 500

internal val bench = Dispatchers.Default.limitedParallelism(2)

private val prints = object : LruCache<String, Bitmap>(MOST_BYTES) {
    override fun sizeOf(key: String, value: Bitmap) = value.byteCount
}

private fun stepped(length: Dp) = ceil(length.value / SIZE_STEP).toInt() * SIZE_STEP.toDouble()

@Composable
private fun Print(
    name: String,
    w: Double,
    h: Double,
    modifier: Modifier,
    fade: (Double, Double) -> Double = { _, _ -> 1.0 },
    cut: Press.() -> Unit,
) {
    val ink = LocalInk.current
    val scale = min(LocalDensity.current.density, SHARPEST).toDouble()
    val key = "$name $w $h $ink"
    var print by remember(key) { mutableStateOf(prints[key]) }
    val alpha = remember(key) { Animatable(if (print == null) 0f else 1f) }
    LaunchedEffect(key) {
        if (print != null) return@LaunchedEffect
        print = withContext(bench) {
            Press(w, h, ink, scale, { ensureActive() }, fade).apply(cut).print
        }.also { prints.put(key, it) }
        alpha.animateTo(1f, tween(FADE_MS))
    }
    print?.let {
        Image(it.asImageBitmap(), null, modifier.graphicsLayer { this.alpha = alpha.value }, contentScale = ContentScale.Crop)
    }
}

@Composable
fun Cover(kind: CoverKind, seed: String, modifier: Modifier = Modifier) = BoxWithConstraints(modifier) {
    val number = hashOf(seed) and 1023
    Print(
        name = "$kind $number",
        w = stepped(maxWidth),
        h = stepped(maxHeight),
        modifier = Modifier.fillMaxSize().graphicsLayer { scaleX = if (number % 2 == 1) -1f else 1f },
    ) { cutCover(kind, number) }
}

@Composable
fun Beast(dreams: Int, modifier: Modifier = Modifier) = BoxWithConstraints(modifier.aspectRatio(25f / 18)) {
    Print("beast ${starsFor(dreams)}", stepped(maxWidth), stepped(maxHeight), Modifier.fillMaxSize()) { cutBeast(dreams) }
}

@Composable
fun Blank(modifier: Modifier = Modifier) = Box(modifier.size(BLANK_WIDTH.dp, BLANK_HEIGHT.dp)) {
    Print("blank", BLANK_WIDTH, BLANK_HEIGHT, Modifier.fillMaxSize(), ::blankFade) { cutBlank() }
}

suspend fun engrave(kind: CoverKind, seed: String, width: Int, height: Int, scale: Double, ink: Ink): Bitmap =
    withContext(bench) {
        Press(width / scale, height / scale, ink, scale, { ensureActive() })
            .apply { cutCover(kind, hashOf(seed) and 1023) }
            .print
    }
