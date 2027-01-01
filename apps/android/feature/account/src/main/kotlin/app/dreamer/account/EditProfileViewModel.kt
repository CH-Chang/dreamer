package app.dreamer.account

import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import androidx.lifecycle.ViewModel
import app.dreamer.data.AccountRepository
import app.dreamer.data.Drive
import app.dreamer.data.GoogleAccess
import app.dreamer.data.MediaFiles
import app.dreamer.data.User
import app.dreamer.data.UserPatch
import app.dreamer.data.noticeOf
import coil3.SingletonImageLoader
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.request.allowHardware
import coil3.toBitmap
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import javax.inject.Inject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val AVATAR_SIZE = 400
private const val AVATAR_QUALITY = 85
private const val WEBP = "image/webp"

internal fun changesOf(user: User, name: String, bio: String, handle: String) = UserPatch(
    handle = handle.takeIf { it != user.handle },
    name = name.trim().takeIf { it != user.name },
    bio = bio.trim().takeIf { it != user.bio },
)

@HiltViewModel
internal class EditProfileViewModel @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val account: AccountRepository,
    private val google: GoogleAccess,
    private val drive: Drive,
    private val media: MediaFiles,
) : ViewModel() {
    suspend fun isHandleFree(handle: String) = account.isHandleFree(handle)

    suspend fun save(patch: UserPatch) {
        if (patch != UserPatch()) account.update(patch)
    }

    suspend fun changeAvatar(user: User, picture: Uri) {
        google.authorize(GoogleAccess.DRIVE)
        val file = shrink(picture)
        val source = drive.upload(file, WEBP, "夢貘-大頭照.webp", properties = mapOf("dreamerAvatar" to user.id))
        media.remember(source, file)
        account.update(UserPatch(avatarUrl = source))
    }

    private suspend fun shrink(picture: Uri): File {
        val request = ImageRequest.Builder(context).data(picture).size(AVATAR_SIZE).allowHardware(false).build()
        val result = SingletonImageLoader.get(context).execute(request) as? SuccessResult
            ?: throw noticeOf("無法讀取這張圖片，請換一張")
        return withContext(Dispatchers.IO) {
            File(context.cacheDir, "avatar.webp").apply {
                outputStream().use { result.image.toBitmap().compress(webp(), AVATAR_QUALITY, it) }
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun webp() =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP
}
