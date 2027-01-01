package app.dreamer.engraving

import android.graphics.Path
import kotlin.math.ceil
import kotlin.math.log2
import kotlin.math.max
import kotlin.math.sin

object Tapir {
    const val FAR =
        "M112 156L142 158C138 178 142 194 146 206C147 212 145 214 140 214L118 214C113 214 112 211 113 206C116 188 110 170 106 160ZM196 146L228 134C222 154 226 184 232 206C233 212 231 214 226 214L205 214C200 214 199 211 200 206C202 184 198 166 190 154Z"
    const val TAIL = "M54 96C44 94 38 102 40 114C44 116 50 112 54 106Z"
    const val BODY =
        "M50 114C52 80 88 64 128 68C156 70 174 62 192 55C210 49 230 54 246 68C260 80 276 88 288 100C299 111 300 127 291 132C285 135 279 130 273 126C262 134 246 139 230 138C220 146 210 152 202 160C199 176 201 194 205 206C206 213 203 216 197 216L172 216C166 216 164 212 166 206C168 190 166 178 161 167C146 173 126 173 111 168C107 178 110 194 114 206C115 213 112 216 106 216L80 216C74 216 73 212 75 206C78 190 72 178 63 165C53 151 48 132 50 114Z"
    const val EAR = "M200 60C191 49 192 35 201 29C213 32 219 46 215 59C211 65 205 65 200 60Z"
    const val EYE = "M231 88C236 80 247 81 252 90C246 95 236 95 231 88Z"

    val lines = listOf(
        "M273 126C266 122 258 122 252 124",
        "M277 101C272 106 271 112 273 118M268 94C263 100 262 106 264 112",
        "M287 113C291 113 293 116 292 120",
        "M80 216C80 210 82 208 84 208M92 216C92 210 94 208 96 208M172 216C172 210 174 208 176 208M184 216C184 210 186 208 188 208",
        "M196 66C182 68 172 80 178 90C184 98 196 92 192 84C190 80 185 82 186 86M180 78C164 78 156 92 164 101C171 107 181 101 177 94C174 90 170 93 171 96M168 92C154 96 150 110 159 116C167 120 174 113 170 107",
        "M204 56C200 48 200 41 203 36",
    )
}

private val flank = listOf(
    Point(84.0, 98.0), Point(102.0, 84.0), Point(122.0, 92.0), Point(138.0, 108.0), Point(116.0, 118.0),
    Point(94.0, 122.0), Point(132.0, 134.0), Point(76.0, 138.0), Point(108.0, 146.0), Point(148.0, 90.0),
)

private const val WIDE = 330
private const val TALL = 222

internal const val BEAST_RATIO = 0.74

internal fun starsFor(dreams: Int) = ceil(log2(dreams + 1.0)).toInt().coerceIn(1, flank.size)

internal fun Press.cutBeast(dreams: Int) {
    val k = w / WIDE
    val lift = h - TALL * k
    fun of(d: String) = placed(d, 0.0, lift, k)
    fun at(x: Double, y: Double) = Point(x * k, y * k + lift)
    val gap = max(1.9, 4.4 * k)

    layer(shape = of(Tapir.FAR), gap = gap, angle = 0.2, edge = 1.0) { ramp(0.0, h, 0.16, 0.05) }
    layer(shape = of(Tapir.TAIL), gap = gap, angle = 1.2, edge = 1.0) { ramp(0.0, h, 0.7, 0.3) }
    layer(
        shape = of(Tapir.BODY),
        gap = gap,
        angle = -1.05,
        cross = 0.9,
        edge = 1.3,
        warp = { u, _ -> sin(u / w * Math.PI) * w * 0.07 },
    ) {
        fun blob(x: Int, y: Int, rx: Int, ry: Int, tone: Double, alpha: Double) {
            val (px, py) = at(x.toDouble(), y.toDouble())
            spot(px, py, rx * k, ry * k, tone, alpha)
        }
        ramp(lift, h, 0.34, 0.2, 0.08)
        save()
        val (x, y) = at(112.0, 112.0)
        val saddle = Path().apply {
            addOval(
                (x - 68 * k).toFloat(), (y - 74 * k).toFloat(), (x + 68 * k).toFloat(), (y + 74 * k).toFloat(),
                Path.Direction.CW,
            )
        }
        clipPath(saddle)
        drawPaint(toned(0.86))
        blob(110, 176, 90, 62, 0.12, 0.95)
        blob(48, 130, 30, 70, 0.3, 0.8)
        restore()
        blob(228, 68, 40, 22, 0.95, 0.8)
        blob(190, 80, 34, 26, 0.6, 0.6)
        blob(276, 100, 26, 16, 0.85, 0.8)
        blob(238, 128, 44, 16, 0.02, 0.9)
        blob(196, 190, 9, 40, 0.6, 0.8)
        blob(98, 192, 12, 36, 0.62, 0.7)
    }
    layer(shape = of(Tapir.EAR), gap = gap, angle = 1.1, edge = 1.2) {
        ramp(lift, lift + 80 * k, 0.8, 0.15)
        val (x, y) = at(203.0, 48.0)
        spot(x, y, 8 * k, 18 * k, 0.02, 0.9)
    }
    for (line in Tapir.lines) {
        stroke(of(line), 3.2 * k + 0.6, ink.ground, 0.85)
        stroke(of(line), 1 + k * 0.4)
    }
    val eye = of(Tapir.EYE)
    fill(eye)
    stroke(eye, 1.1, ink.cut)
    val (pupilX, pupilY) = at(242.0, 87.0)
    fill(circle(pupilX, pupilY, 2.7 * k), ink.cut)

    val stars = flank.take(starsFor(dreams)).map { at(it.x, it.y) }
    val chain = Path()
    stars.forEachIndexed { i, (x, y) -> if (i == 0) chain.moveTo(x, y) else chain.lineTo(x, y) }
    stroke(chain, 0.9, ink.cut, 0.8)
    for ((x, y) in stars) {
        fill(circle(x, y, 6.5 * k), ink.ground)
        fill(starShape(x, y, 8 * k), ink.line)
    }
}
