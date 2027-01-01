package app.dreamer.data

import androidx.datastore.core.DataStore
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.serialization.Serializable

enum class AiPath { Choose, Key, Project }

@Serializable
data class SavedAiGuide(val path: AiPath = AiPath.Choose, val project: String = "")

@Singleton
class AiGuide @Inject internal constructor(
    private val saved: DataStore<SavedAiGuide>,
    private val sessions: SessionStore,
    private val own: OwnAi,
) {
    private val open = MutableStateFlow(false)

    val isOpen = open.asStateFlow()
    val place = saved.data

    suspend fun isNeeded(): Boolean {
        val isCustom = sessions.current()?.user?.aiMode == AiMode.Custom
        if (!isCustom || own.state.first().isReady) return false
        open()
        return true
    }

    suspend fun open(path: AiPath? = null) {
        if (path != null) go(path)
        open.value = true
    }

    suspend fun go(path: AiPath) {
        saved.updateData { it.copy(path = path) }
    }

    suspend fun rememberProject(project: String) {
        saved.updateData { it.copy(project = project) }
    }

    fun close() {
        open.value = false
    }

    suspend fun finish() {
        close()
        saved.updateData { SavedAiGuide() }
    }
}
