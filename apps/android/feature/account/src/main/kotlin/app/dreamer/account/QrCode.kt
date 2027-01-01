package app.dreamer.account

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.dreamer.ui.Corner

private const val BORDER = 4
private val paper = Color(0xFFECE5D4)
private val onPaper = Color(0xFF1D1A14)

@Composable
internal fun QrCode(text: String, label: String) {
    val code = remember(text) { Qr.encode(text) }
    Canvas(Modifier.size(208.dp).background(paper, Corner).semantics { contentDescription = label }) {
        val count = code.size + BORDER * 2
        fun edge(index: Int) = (size.width * (index + BORDER) / count).toInt().toFloat()
        for (y in code.indices) {
            var x = 0
            while (x < code.size) {
                val start = x
                while (x < code.size && code[y][x]) x++
                if (x > start) drawRect(onPaper, Offset(edge(start), edge(y)), Size(edge(x) - edge(start), edge(y + 1) - edge(y)))
                x++
            }
        }
    }
}
