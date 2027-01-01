package app.dreamer.data

import android.app.Activity
import android.content.Context
import android.content.Intent
import androidx.core.content.edit
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

enum class AppInterface { Native, Web }

private const val CHOICE = "choice"

@Singleton
class InterfaceStore @Inject constructor(@ApplicationContext context: Context) {
    private val saved = context.getSharedPreferences("interface", Context.MODE_PRIVATE)

    val choice get() = saved.getString(CHOICE, null)?.let(AppInterface::valueOf)

    fun choose(choice: AppInterface) = saved.edit(commit = true) { putString(CHOICE, choice.name) }

    fun switchTo(choice: AppInterface, activity: Activity) {
        choose(choice)
        val launch = checkNotNull(activity.packageManager.getLaunchIntentForPackage(activity.packageName))
        activity.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TASK))
    }
}
