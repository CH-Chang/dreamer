package app.dreamer.data

import androidx.datastore.core.DataStore
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable

@Serializable
internal data class Session(
    val user: User,
    val token: String,
    val keyAlias: String,
    val issuedAt: Long,
    val hasGoogleAccount: Boolean = false,
)

@Serializable
internal data class SavedSession(val session: Session? = null, val unseenCodes: String? = null)

@Singleton
internal class SessionStore @Inject constructor(
    private val saved: DataStore<SavedSession>,
    private val keys: SigningKeys,
) {
    private val expired = MutableStateFlow(false)

    val session = saved.data.map { it.session }
    val isExpired = expired.asStateFlow()

    suspend fun current() = session.first()

    suspend fun open(user: User, token: String, signingKey: String) {
        val alias = "session-${UUID.randomUUID()}"
        keys.save(alias, signingKey)
        expired.value = false
        replace {
            val former = it.session?.takeIf { session -> session.user.id == user.id }
            it.copy(session = Session(user, token, alias, System.currentTimeMillis(), former?.hasGoogleAccount == true))
        }
    }

    suspend fun updateUser(user: User) = change { if (it.user.id == user.id) it.copy(user = user) else it }

    suspend fun rememberGoogle() = change { it.copy(hasGoogleAccount = true) }

    suspend fun close(token: String, isExpired: Boolean = false) = replace {
        if (it.session?.token != token) return@replace it
        expired.value = isExpired
        it.copy(session = null)
    }

    suspend fun hasUnseenCodes() = saved.data.first().let { it.session != null && it.session.user.id == it.unseenCodes }

    suspend fun markCodes(areUnseen: Boolean) {
        saved.updateData { it.copy(unseenCodes = if (areUnseen) it.session?.user?.id else null) }
    }

    private suspend fun change(change: (Session) -> Session) = replace { it.copy(session = it.session?.let(change)) }

    private suspend fun replace(change: (SavedSession) -> SavedSession) {
        var former: Session? = null
        val next = saved.updateData {
            former = it.session
            change(it)
        }.session
        former?.keyAlias?.takeIf { it != next?.keyAlias }?.let(keys::delete)
    }
}
