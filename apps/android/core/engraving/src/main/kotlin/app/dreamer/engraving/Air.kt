package app.dreamer.engraving

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.random.Random

internal data class Living(
    val stars: List<Point> = emptyList(),
    val wick: Moon? = null,
    val moon: Moon? = null,
    val rings: Moon? = null,
    val ripples: Box? = null,
    val feathers: Box? = null,
    val leaves: Box? = null,
    val bubbles: Box? = null,
    val sparks: Box? = null,
)

private const val FEATHER =
    "M-14 5C-6 1 4 -2 15 -5C8 4 -2 7 -10 5M-10 3.5C0 1 8 -1 15 -5M-3 1L-1 6M2 -1L4 4M-5 2L-4 -1M1 -.5L3 -3"
private const val LEAF = "M-8 0C-4 -5 4 -5 8 0C4 5 -4 5 -8 0M-10 0H8M-3 0L0 -3M-1 0L2 3"
private const val CRUMB_MS = 1500.0
private const val SHOOTING_MS = 1300.0

private class Crumb(val born: Double, val from: Point, val to: Point, val size: Double)

private class Shooting(val born: Double, val x: Double, val y: Double)

internal class Air(private val w: Double, private val h: Double, private val ink: Ink, private val living: Living) {
    private val brush = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ink.leaf }
    private val pen = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = ink.line
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val starMark = starShape(0.0, 0.0, 1.0)
    private val fallingShape = drawn(if (living.feathers != null) FEATHER else LEAF)
    private val crumbs = mutableListOf<Crumb>()
    private var shooting: Shooting? = null
    private var nextShooting = -1.0

    fun draw(canvas: Canvas, time: Double, isStill: Boolean) {
        val t = if (isStill) 0.0 else time / 1000
        living.wick?.let { canvas.flame(it, t) }
        if (isStill) return
        canvas.twinkle(t)
        living.ripples?.let { canvas.ripple(it, t) }
        living.rings?.let { canvas.ring(it, t) }
        (living.feathers ?: living.leaves)?.let { canvas.fall(it, t) }
        living.bubbles?.let { canvas.bubble(it, t) }
        living.sparks?.let { canvas.spark(it, t) }
        canvas.crumble(time)
        if (living.moon != null) canvas.shoot(time)
    }

    fun scatter(time: Double, from: Point, many: Int, aim: () -> Point) =
        repeat(many) { crumbs += Crumb(time + it * 60, from, aim(), 4 + Random.nextDouble() * 5) }

    private fun Canvas.star(x: Double, y: Double, size: Double, alpha: Double) {
        brush.color = ink.leaf
        brush.alpha = shade(alpha)
        save()
        translate(x.toFloat(), y.toFloat())
        scale(size.toFloat(), size.toFloat())
        drawPath(starMark, brush)
        restore()
    }

    private fun shade(alpha: Double) = (alpha.coerceIn(0.0, 1.0) * 255).toInt()

    private fun line(width: Double, alpha: Double) = pen.apply {
        strokeWidth = width.toFloat()
        this.alpha = shade(alpha)
    }

    private fun oval(x: Double, y: Double, rx: Double, ry: Double) =
        RectF((x - rx).toFloat(), (y - ry).toFloat(), (x + rx).toFloat(), (y + ry).toFloat())

    private fun Canvas.flame(wick: Moon, t: Double) {
        val (x, y) = wick
        val r = wick.radius * (1 + sin(t * 3.7) * 0.03)
        val sway = sin(t * 2.1) * wick.radius * 0.2 + sin(t * 5.3) * wick.radius * 0.08
        val shape = Path().apply {
            moveTo(x, y)
            cubicTo(x - r * 1.1, y - r * 0.5, x - r * 0.7 + sway * 0.4, y - r * 1.9, x + sway, y - r * 3.5)
            cubicTo(x + r * 0.6 + sway * 0.6, y - r * 2, x + r * 1.1, y - r * 0.6, x, y)
            close()
        }
        brush.color = ink.leaf
        drawPath(shape, brush)
        drawPath(shape, line(0.8, 1.0))
    }

    private fun Canvas.twinkle(t: Double) = living.stars.forEachIndexed { i, (x, y) ->
        val glint = sin(t * 0.7 + i * 2.6).pow(12)
        if (glint >= 0.05) star(x, y, 4 + glint * 5, glint)
    }

    private fun Canvas.ripple(box: Box, t: Double) = repeat(4) { i ->
        val turn = t / 6.5 + i * 0.25
        val place = floor(turn) * 4 + i
        val depth = grain(place + 0.3)
        for (lag in listOf(0.0, 0.14)) {
            val life = turn % 1 - lag
            if (life < 0) continue
            val r = (8 + ease(life) * 60) * (0.4 + depth * 0.7)
            val x = mix(box.left, box.right, grain(place))
            drawOval(oval(x, mix(box.top, box.bottom, depth), r, r * 0.2), line(1.0, sin(life * Math.PI) * 0.8))
        }
    }

    private fun Canvas.ring(moon: Moon, t: Double) = repeat(3) { i ->
        val age = (t / 10 + i / 3.0) % 1
        val (x, y, r) = moon
        val bounds = oval(x, y, r * (0.8 + age * 0.7), r * (0.1 + age * 0.22))
        drawArc(bounds, 20f, 140f, false, line(1.0, sin(age * Math.PI) * 0.8))
    }

    private fun Canvas.fall(box: Box, t: Double) {
        val isFeather = living.feathers != null
        val many = if (isFeather) 3 else 6
        repeat(many) { i ->
            val turn = t / (if (isFeather) 17 else 13) + i.toDouble() / many
            val age = turn % 1
            val place = floor(turn) * many + i
            val size = (if (isFeather) 1.0 else 0.7) * (0.8 + grain(place) * 0.7)
            val alpha = min(1.0, min(age * 8, (1 - age) * 6))
            save()
            translate(
                (mix(box.left, box.right, grain(place + 0.7)) + sin(age * 9 + i) * 34 - age * 40).toFloat(),
                mix(box.top - 20, box.bottom, age).toFloat(),
            )
            rotate(Math.toDegrees(cos(age * 9 + i) * 0.7 + i).toFloat())
            scale(size.toFloat(), (size * if (isFeather) 1.0 else 0.4 + 0.6 * abs(sin(age * 12 + i))).toFloat())
            brush.color = if (i % 2 == 1) ink.leaf else ink.ground
            brush.alpha = shade(alpha)
            drawPath(fallingShape, brush)
            drawPath(fallingShape, line(0.9 / size, alpha))
            restore()
        }
    }

    private fun Canvas.bubble(box: Box, t: Double) = repeat(9) { i ->
        val age = (t / 12 + i / 9.0) % 1
        val x = mix(box.left, box.right, 0.12 + grain(i.toDouble()) * 0.8) + sin(age * 14 + i) * 5
        val r = 1.5 + grain(i + 9.0) * 3
        drawOval(oval(x, mix(box.bottom, box.top, age), r, r), line(0.9, sin(age * Math.PI) * 0.8))
    }

    private fun Canvas.spark(box: Box, t: Double) = repeat(5) { i ->
        val age = (t / 11 + i / 5.0) % 1
        val x = mix(box.left, box.right, grain(i + 2.0)) + sin(age * 5 + i) * 16
        val y = mix(box.bottom, box.top, age * 0.6 + grain(i.toDouble()) * 0.3)
        star(x, y, 3 + grain(i.toDouble()) * 2.4, sin(age * Math.PI) * 0.9)
    }

    private fun Canvas.crumble(time: Double) {
        crumbs.removeAll { time - it.born >= CRUMB_MS }
        for (crumb in crumbs) {
            if (time < crumb.born) continue
            val age = clamp((time - crumb.born) / CRUMB_MS)
            val go = ease(age)
            val x = mix(crumb.from.x, crumb.to.x, go)
            val y = mix(crumb.from.y, crumb.to.y, go) - sin(go * Math.PI) * 30
            star(x, y, crumb.size * (1 - go * 0.4), (1 - age) * 3)
        }
    }

    private fun Canvas.shoot(time: Double) {
        if (nextShooting < 0) nextShooting = time + 25_000 + Random.nextDouble() * 40_000
        if (time > nextShooting) {
            shooting = Shooting(time, w * (0.15 + Random.nextDouble() * 0.4), h * (0.05 + Random.nextDouble() * 0.16))
            nextShooting = time + 40_000 + Random.nextDouble() * 50_000
        }
        val star = shooting ?: return
        val age = (time - star.born) / SHOOTING_MS
        if (age > 1) {
            shooting = null
            return
        }
        val go = 1 - (1 - age).pow(3)
        val tail = sin(age * Math.PI)
        val x = (star.x + go * w * 0.42).toFloat()
        val y = (star.y + go * h * 0.17).toFloat()
        val endX = (x - tail * w * 0.24).toFloat()
        val endY = (y - tail * h * 0.097).toFloat()
        val trail = Paint(line(1.8, tail)).apply {
            shader = LinearGradient(endX, endY, x, y, Color.TRANSPARENT, ink.leaf, Shader.TileMode.CLAMP)
        }
        drawLine(endX, endY, x, y, trail)
        star(x.toDouble(), y.toDouble(), 9.0, tail)
    }
}
