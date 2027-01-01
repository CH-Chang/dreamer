package app.dreamer.account

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.os.PersistableBundle
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import app.dreamer.ui.Button
import app.dreamer.ui.Glyph
import app.dreamer.ui.Look

private fun Context.copySecret(text: String) {
    val clip = ClipData.newPlainText(null, text)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) clip.description.extras = PersistableBundle().apply {
        putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true)
    }
    getSystemService(ClipboardManager::class.java).setPrimaryClip(clip)
}

@Composable
internal fun CopyButton(text: String, label: String) {
    val context = LocalContext.current
    var isCopied by remember(text) { mutableStateOf(false) }
    Button(
        label = if (isCopied) "已複製" else label,
        onClick = {
            context.copySecret(text)
            isCopied = true
        },
        look = Look.Ghost,
        glyph = if (isCopied) Glyph.Check else Glyph.Copy,
        isSmall = true,
    )
}
