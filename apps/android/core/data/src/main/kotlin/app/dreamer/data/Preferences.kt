package app.dreamer.data

import androidx.datastore.core.DataStore
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.serialization.Serializable

enum class ThemeChoice { System, Light, Dark }

enum class MotionChoice { Auto, Full, Reduced }

@Serializable
data class Preferences(
    val theme: ThemeChoice = ThemeChoice.System,
    val motion: MotionChoice = MotionChoice.Auto,
    val showsKeepsakes: Boolean = true,
    val blocksScreenshots: Boolean = false,
    val knowsMicrophone: Boolean = false,
)

@Singleton
class PreferenceStore @Inject internal constructor(private val saved: DataStore<Preferences>) {
    val preferences = saved.data

    suspend fun change(change: (Preferences) -> Preferences) {
        saved.updateData(change)
    }
}
