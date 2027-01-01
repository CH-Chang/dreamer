package app.dreamer.data

import androidx.paging.PagingData
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.update

enum class Circle { Followers, Following, Friends, Blocked }

enum class RelationAct(internal val method: String) { Follow("follow"), Unfollow("unfollow"), Unblock("unblock") }

internal fun Relation.after(act: RelationAct) = when (act) {
    RelationAct.Follow -> copy(follows = true)
    RelationAct.Unfollow -> copy(follows = false)
    RelationAct.Unblock -> copy(blocked = false)
}

private fun Boolean.toInt() = if (this) 1 else 0

internal fun Profile.with(change: Relation?): Profile {
    if (change == null || relation == null) return this
    return copy(
        relation = change,
        followers = followers + change.follows.toInt() - relation.follows.toInt(),
        following = following + change.followedBy.toInt() - relation.followedBy.toInt(),
    )
}

@Singleton
class PeopleRepository @Inject internal constructor(
    private val api: Api,
    private val dreams: DreamRepository,
    private val publicDreams: PublicDreams,
    private val signals: Signals,
    account: AccountRepository,
    scope: CoroutineScope,
) {
    private val revision = MutableStateFlow(0)
    private val relations = MutableStateFlow(emptyMap<String, Relation>())
    private val blocked = MutableSharedFlow<String>(extraBufferCapacity = 8)

    val blocks = blocked.asSharedFlow()

    init {
        account.onChange(scope) {
            relations.value = emptyMap()
            refresh()
        }
    }

    fun profile(handle: String): Flow<Loaded<Profile?>> =
        combine(merge(revision, signals.changes.filter { it.type == FOLLOW }).load { read(handle) }, relations) { loaded, changes ->
            if (loaded is Loaded.Ready) Loaded.Ready(loaded.value?.let { it.with(changes[it.handle]) }) else loaded
        }

    fun relation(handle: String): Flow<Relation?> = relations.map { it[handle] }.distinctUntilChanged()

    fun circle(circle: Circle, handle: String): Flow<PagingData<Person>> = pages { cursor ->
        val page: Page<Person> = when (circle) {
            Circle.Followers -> api.call("social/followers", api.argument(handle), api.argument(cursor))
            Circle.Following -> api.call("social/following", api.argument(handle), api.argument(cursor))
            Circle.Friends -> api.call("social/friends", api.argument(cursor))
            Circle.Blocked -> api.call("social/blocked", api.argument(cursor))
        }
        relations.update { it + page.items.associate { person -> person.handle to person.relation } }
        page
    }

    fun refresh() = revision.update { it + 1 }

    suspend fun relate(handle: String, former: Relation, act: RelationAct) {
        show(handle, former.after(act))
        try {
            show(handle, api.call("social/${act.method}", api.argument(handle)))
        } catch (error: Exception) {
            show(handle, former)
            throw error
        }
        if (act == RelationAct.Unblock) publicDreams.clear() else publicDreams.reset(Shelf(isFollowing = true))
        refresh()
    }

    suspend fun block(handle: String) {
        show(handle, api.call("social/block", api.argument(handle)))
        publicDreams.forgetAuthor(handle)
        publicDreams.reset(Shelf(isFollowing = true))
        blocked.tryEmit(handle)
        dreams.refresh()
        refresh()
    }

    suspend fun report(report: Report) = api.run("social/report", api.argument(report))

    private suspend fun read(handle: String) = api.call<Profile?>("users/author", api.argument(handle)).also { profile ->
        profile?.relation?.let { show(profile.handle, it) }
    }

    private fun show(handle: String, relation: Relation) = relations.update { it + (handle to relation) }
}
