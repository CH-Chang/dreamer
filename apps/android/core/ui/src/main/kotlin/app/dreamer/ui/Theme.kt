package app.dreamer.ui

import android.provider.Settings
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.LocalTextSelectionColors
import androidx.compose.foundation.text.selection.TextSelectionColors
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.dreamer.data.MotionChoice
import app.dreamer.data.ThemeChoice
import app.dreamer.engraving.LocalCalm
import app.dreamer.engraving.LocalInk
import app.dreamer.engraving.LocalScene
import app.dreamer.engraving.Pace
import app.dreamer.engraving.Scene

object Type {
    val grand = TextStyle(fontSize = 44.sp, lineHeight = 56.sp, fontWeight = FontWeight.Medium)
    val title = TextStyle(fontSize = 32.sp, lineHeight = 44.sp, fontWeight = FontWeight.Medium)
    val head = TextStyle(fontSize = 18.sp, lineHeight = 28.sp, fontWeight = FontWeight.Medium)
    val tale = TextStyle(fontSize = 16.sp, lineHeight = 32.sp)
    val body = TextStyle(fontSize = 15.sp, lineHeight = 24.sp)
    val strong = body.copy(fontWeight = FontWeight.Medium)
    val small = TextStyle(fontSize = 13.sp, lineHeight = 20.sp)
}

val Corner = RoundedCornerShape(4.dp)
val Tide = CubicBezierEasing(0.22f, 0.8f, 0.2f, 1f)
val Swift = CubicBezierEasing(0.16f, 1f, 0.3f, 1f)

private val wideFrom = 768.dp
private const val THEME_FADE_MS = 300

val LocalIsWide = staticCompositionLocalOf { false }

@Composable
fun DreamerTheme(theme: ThemeChoice, motion: MotionChoice, content: @Composable () -> Unit) {
    val isDark = when (theme) {
        ThemeChoice.System -> isSystemInDarkTheme()
        ThemeChoice.Dark -> true
        ThemeChoice.Light -> false
    }
    val resolver = LocalContext.current.contentResolver
    val isStill = remember { Settings.Global.getFloat(resolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
    val palette = if (isDark) night else day
    val ground by animateColorAsState(palette.ground, tween(THEME_FADE_MS), label = "ground")
    val scene = remember { Scene() }
    CompositionLocalProvider(
        LocalPalette provides palette,
        LocalInk provides palette.ink,
        LocalScene provides scene,
        LocalCalm provides (isStill || motion == MotionChoice.Reduced || motion == MotionChoice.Auto && Pace.isSlow),
        LocalContentColor provides palette.fore,
        LocalTextSelectionColors provides TextSelectionColors(palette.accent, palette.accent.copy(alpha = 0.35f)),
    ) {
        BoxWithConstraints(Modifier.fillMaxSize().background(ground)) {
            CompositionLocalProvider(LocalIsWide provides (maxWidth >= wideFrom), content = content)
        }
    }
}
