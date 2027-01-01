package app.dreamer.data

import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.serialization.Serializable

@Serializable
data class ModelChoices(val text: ModelChoice, val comic: ModelChoice, val video: ModelChoice) {
    operator fun get(kind: ModelKind) = when (kind) {
        ModelKind.Text -> text
        ModelKind.Comic -> comic
        ModelKind.Video -> video
    }
}

@Singleton
class ModelRepository @Inject internal constructor(private val api: Api) {
    suspend fun list(): ModelChoices = api.call("models/list")

    suspend fun save(kind: ModelKind, choice: ModelChoice) =
        api.run("models/save", api.argument(kind), api.argument(choice))
}
