package app.dreamer.ui

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import app.dreamer.engraving.Ink

@Immutable
class Palette(
    val isDark: Boolean,
    val ground: Color,
    val panel: Color,
    val raised: Color,
    val lifted: Color,
    val edgeGround: Color,
    val accent: Color,
    val accentBright: Color,
    val accentDeep: Color,
    val leaf: Color,
    val etch: Color,
    val warn: Color,
    val fore: Color,
    val dim: Color,
    val faint: Color,
    val onAccent: Color,
    val line: Color,
    val edge: Color,
    val scrim: Color,
    val bubble: Color,
    val bubbleMine: Color,
    val moonLow: Color,
    val moonDark: Color,
    val moonRim: Color,
) {
    val ink = Ink(isDark, ground.toArgb(), etch.toArgb(), leaf.toArgb())
    val glow = accent.copy(alpha = 0.13f)
    val veil = ground.copy(alpha = 0.72f)
}

internal val night = Palette(
    isDark = true,
    ground = Color(0xFF080B12),
    panel = Color(0xFF0E131D),
    raised = Color(0xFF131925),
    lifted = Color(0xFF1A2130),
    edgeGround = Color(0xFF2A3345),
    accent = Color(0xFFE2C07A),
    accentBright = Color(0xFFF1D595),
    accentDeep = Color(0xFFB99A5E),
    leaf = Color(0xFFF1D595),
    etch = Color(0xFFA98D58),
    warn = Color(0xFFF09A82),
    fore = Color(0xFFECE5D4),
    dim = Color(0xFFB9B2A1),
    faint = Color(0xFFA39D8D),
    onAccent = Color(0xFF14100A),
    line = Color(0x2EECE5D4),
    edge = Color(0x73ECE5D4),
    scrim = Color(0xA605070C),
    bubble = Color(0xFF1A2130),
    bubbleMine = Color(0xFF2A2820),
    moonLow = Color(0xFFE2C07A),
    moonDark = Color(0xFF0E131D),
    moonRim = Color(0x73ECE5D4),
)

internal val day = Palette(
    isDark = false,
    ground = Color(0xFFF3ECDD),
    panel = Color(0xFFFAF5E9),
    raised = Color(0xFFEBE2CD),
    lifted = Color(0xFFE4D9C1),
    edgeGround = Color(0xFFD3C5A2),
    accent = Color(0xFF704A0D),
    accentBright = Color(0xFF583804),
    accentDeep = Color(0xFF94691F),
    leaf = Color(0xFFD9A944),
    etch = Color(0xFF33270F),
    warn = Color(0xFF96301B),
    fore = Color(0xFF241D12),
    dim = Color(0xFF50462F),
    faint = Color(0xFF5B5343),
    onAccent = Color(0xFFFFFAF0),
    line = Color(0x33241D12),
    edge = Color(0x99241D12),
    scrim = Color(0x663A2E18),
    bubble = Color(0xFFE9E1CF),
    bubbleMine = Color(0xFFECDCB6),
    moonLow = Color(0xFFD9A944),
    moonDark = Color(0xFFF3ECDD),
    moonRim = Color(0x99241D12),
)

val LocalPalette = staticCompositionLocalOf { night }
