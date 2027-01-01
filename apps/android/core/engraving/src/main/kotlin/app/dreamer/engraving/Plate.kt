package app.dreamer.engraving

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Shader
import android.util.LruCache
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onVisibilityChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.temporal.ChronoUnit
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.random.Random
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext

sealed interface Picture {
    data class Sky(val cover: CoverKind? = null, val dreams: Int? = null, val date: LocalDate? = null) : Picture
    data class Dream(val cover: CoverKind, val seed: String) : Picture
    data class Key(val isLit: Boolean = false) : Picture
}

@Stable
class Scene {
    private var air: Air? = null
    private var mouth: Point? = null
    internal var place: LayoutCoordinates? = null
    private var density = 1f
    internal var time = 0.0

    internal fun hang(next: Air, goal: Point?, scale: Float) {
        air = next
        mouth = goal
        density = scale
    }

    internal fun takeDown(former: Air) {
        if (air === former) air = null
    }

    private fun inside(at: Offset): Point? {
        val place = place?.takeIf(LayoutCoordinates::isAttached) ?: return null
        val local = place.windowToLocal(at)
        return Point(
            (local.x.coerceIn(0f, place.size.width.toFloat()) / density).toDouble(),
            (local.y.coerceIn(0f, place.size.height.toFloat()) / density).toDouble(),
        )
    }

    fun pulse(at: Offset, strength: Double = 1.0) {
        val from = inside(at) ?: return
        val reach = 40 + strength * 40
        air?.scatter(time, from, (3 + strength * 4).roundToInt()) {
            Point(from.x + (Random.nextDouble() - 0.5) * reach * 2, from.y + (Random.nextDouble() - 0.5) * reach)
        }
    }

    suspend fun fly(from: Offset) {
        val start = inside(from) ?: return
        val goal = mouth ?: return
        val air = air ?: return
        air.scatter(time, start, 7) { goal }
        delay(FLIGHT_MS)
    }
}

val LocalScene = staticCompositionLocalOf { Scene() }
val LocalCalm = staticCompositionLocalOf { false }

private const val FLIGHT_MS = 1900L
private const val SWAP_MS = 900
private const val BREATH_MS = 5600.0
private const val FRAME_MS = 30
private val swapEasing = CubicBezierEasing(0.5f, 0f, 0.1f, 1f)

private class Sheet(val board: Bitmap, val beast: Bitmap?, val place: Place?, val air: Air, val mouth: Point?)

private fun Press.soften(isTall: Boolean) {
    val (black, clear) = Color.BLACK to Color.TRANSPARENT
    val shader = if (isTall) {
        LinearGradient((w * 0.8).toFloat(), 0f, w.toFloat(), 0f, black, clear, Shader.TileMode.CLAMP)
    } else {
        LinearGradient(0f, (h * 0.9).toFloat(), 0f, h.toFloat(), black, clear, Shader.TileMode.CLAMP)
    }
    val paint = Paint().apply {
        this.shader = shader
        xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN)
    }
    canvas.drawPaint(paint)
}

private fun engraveSheet(
    picture: Picture,
    w: Double,
    h: Double,
    isTall: Boolean,
    ink: Ink,
    scale: Double,
    checkpoint: () -> Unit,
): Sheet {
    val press = Press(w, h, ink, scale, checkpoint) { x, y ->
        if (isTall) clamp((w - x) / (w * 0.26)) else clamp((h - y) / (h * 0.12))
    }
    var place: Place? = null
    var beast: Bitmap? = null
    val living = when (picture) {
        is Picture.Dream -> press.cutCover(picture.cover, hashOf(picture.seed) and 1023)
        is Picture.Key -> press.cutKey(picture.isLit)
        is Picture.Sky -> {
            val now = LocalDateTime.now()
            val land = press.cutLandscape(picture.date ?: now.toLocalDate(), now, isTall, picture.cover)
            if (picture.dreams != null) {
                place = beastPlace(land.mound, w, h, isTall, picture.dreams)
                beast = Press(place.size, place.size * BEAST_RATIO, ink, scale, checkpoint)
                    .apply { cutBeast(picture.dreams) }
                    .print
            }
            land.living
        }
    }
    press.soften(isTall)
    val mouth = place?.let { Point(it.left + it.size * 0.88, it.top + it.size * 0.4) }
    return Sheet(press.print, beast, place, Air(w, h, ink, living), mouth)
}

private val sheets = LruCache<String, Sheet>(3)

private fun sheetKey(picture: Picture, w: Double, h: Double, ink: Ink) =
    "$picture $w $h $ink ${LocalDateTime.now().truncatedTo(ChronoUnit.HOURS)}"

@Composable
fun Plate(picture: Picture, modifier: Modifier = Modifier, isTall: Boolean = false) = BoxWithConstraints(modifier) {
    val ink = LocalInk.current
    val scene = LocalScene.current
    val density = LocalDensity.current.density
    val w = maxWidth.value.toDouble()
    val h = maxHeight.value.toDouble()
    val key = sheetKey(picture, w, h, ink)
    var sheet by remember { mutableStateOf(sheets[key]) }

    LaunchedEffect(key) {
        sheet = sheets[key] ?: withContext(bench) {
            engraveSheet(picture, w, h, isTall, ink, min(density, SHARPEST).toDouble()) { ensureActive() }
        }.also { sheets.put(key, it) }
    }
    DisposableEffect(sheet) {
        val shown = sheet
        if (shown != null) scene.hang(shown.air, shown.mouth, density)
        onDispose { if (shown != null) scene.takeDown(shown.air) }
    }

    Crossfade(
        targetState = sheet,
        modifier = Modifier.fillMaxSize().onGloballyPositioned { scene.place = it },
        animationSpec = tween(SWAP_MS, easing = swapEasing),
        label = "plate",
    ) { shown -> if (shown != null) SheetView(shown, density, scene) }
}

@Composable
private fun SheetView(sheet: Sheet, density: Float, scene: Scene) {
    val isCalm = LocalCalm.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var isInSight by remember { mutableStateOf(true) }
    val time = remember { mutableDoubleStateOf(0.0) }

    LaunchedEffect(sheet, isCalm, isInSight) {
        if (isCalm || !isInSight) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            val meter = PaceMeter()
            while (true) withFrameMillis { now ->
                if (meter.isSlowAfter(now)) Pace.isSlow = true
                if (now - time.doubleValue < FRAME_MS) return@withFrameMillis
                time.doubleValue = now.toDouble()
                scene.time = now.toDouble()
            }
        }
    }

    Box(Modifier.fillMaxSize().onVisibilityChanged(minFractionVisible = 0.01f) { isInSight = it }) {
        Image(
            remember(sheet) { sheet.board.asImageBitmap() }, null, Modifier.fillMaxSize().graphicsLayer(),
            contentScale = ContentScale.FillBounds,
        )
        if (sheet.beast != null && sheet.place != null) {
            val (left, top, size) = sheet.place
            Image(
                remember(sheet) { sheet.beast.asImageBitmap() },
                null,
                Modifier.offset(left.dp, top.dp).size(size.dp, (size * BEAST_RATIO).dp).graphicsLayer {
                    val breath = ((1 - cos(time.doubleValue / BREATH_MS * TAU)) / 2).toFloat()
                    transformOrigin = TransformOrigin(0.5f, 1f)
                    scaleX = 1 + breath * 0.006f
                    scaleY = 1 + breath * 0.018f
                },
                contentScale = ContentScale.FillBounds,
            )
        }
        Canvas(Modifier.fillMaxSize().graphicsLayer()) {
            val now = time.doubleValue
            scale(density, Offset.Zero) { sheet.air.draw(drawContext.canvas.nativeCanvas, now, isCalm) }
        }
    }
}
