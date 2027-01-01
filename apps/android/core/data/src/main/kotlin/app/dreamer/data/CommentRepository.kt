package app.dreamer.data

import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
private data class CommentInput(
    @SerialName("target_type") val targetType: String,
    @SerialName("target_id") val targetId: String,
    val content: String,
    @SerialName("parent_id") val parentId: String?,
)

data class CommentThread(val root: Comment, val replies: List<Comment>)

@Singleton
class CommentRepository @Inject internal constructor(
    private val api: Api,
    private val publicDreams: PublicDreams,
    people: PeopleRepository,
    account: AccountRepository,
    scope: CoroutineScope,
) {
    private val revision = MutableStateFlow(0)
    private val unsent = mutableMapOf<String, String>()

    init {
        scope.launch { people.blocks.collect { refresh() } }
        account.onChange(scope) { synchronized(unsent) { unsent.clear() } }
    }

    fun on(dreamId: String): Flow<Loaded<List<Comment>>> = revision.load { api.call("comments/list", api.argument(dreamId)) }

    suspend fun write(dreamId: String, content: String, parentId: String?): Comment {
        val input = CommentInput("dream", dreamId, content, parentId)
        val comment = api.call<Comment>("comments/create", api.argument(input))
        publicDreams.addComments(dreamId, 1)
        refresh()
        return comment
    }

    suspend fun delete(dreamId: String, id: String, amount: Int) {
        api.run("comments/delete", api.argument(id))
        publicDreams.addComments(dreamId, -amount)
        refresh()
    }

    fun refresh() = revision.update { it + 1 }

    fun unsent(place: String) = synchronized(unsent) { unsent[place].orEmpty() }

    fun keep(place: String, text: String) = synchronized(unsent) { unsent[place] = text }
}

fun List<Comment>.threaded(): List<CommentThread> {
    val replies = filter { it.parentId != null }.groupBy(Comment::parentId)
    return filter { it.parentId == null }.map { CommentThread(it, replies[it.id].orEmpty()) }
}

fun List<Comment>.removedWith(id: String) = count { it.author != null && (it.id == id || it.parentId == id) }
