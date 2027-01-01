package app.dreamer.account

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class AccountFiles : FileProvider(R.xml.account_files)

private const val APK = "application/vnd.android.package-archive"

internal fun Context.addressOf(file: File): Uri = FileProvider.getUriForFile(this, "$packageName.account", file)

internal suspend fun Context.shareFile(name: String, type: String, text: String) {
    val file = withContext(Dispatchers.IO) {
        File(cacheDir, "export").apply { mkdirs() }.resolve(name).apply { writeText(text) }
    }
    val intent = Intent(Intent.ACTION_SEND)
        .setType(type)
        .putExtra(Intent.EXTRA_TITLE, name)
        .putExtra(Intent.EXTRA_STREAM, addressOf(file))
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    startActivity(Intent.createChooser(intent, null))
}

internal fun Context.install(file: File) = startActivity(
    Intent(Intent.ACTION_VIEW)
        .setDataAndType(addressOf(file), APK)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK),
)
